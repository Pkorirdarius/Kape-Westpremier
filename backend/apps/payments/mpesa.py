"""M-Pesa fallback and C2B processing.

Safaricom callbacks are unsigned, so the views authenticate them with a secret
path/header and an optional IP allow-list before these functions run. Every
amount and payer is still checked against the server's Payment record: a valid
secret never turns an untrusted payload into a paid booking.
"""

from __future__ import annotations

import logging
from datetime import timedelta
from decimal import Decimal, InvalidOperation

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import F, Q
from django.utils import timezone

from apps.common.utils import normalise_kenyan_phone

from .models import Payment, PaymentWebhookEvent
from .providers.registry import get_provider, is_enabled
from .refunds import RefundError, create_refund
from .sanitize import redact_payload
from .services import (
    InvalidCallback,
    _mark_for_review,
    _mpesa_amount_error,
    _mpesa_phone_error,
    complete_payment,
)
from .transitions import record_payment_event, record_security_event

logger = logging.getLogger(__name__)

ACCEPTED = {"ResultCode": 0, "ResultDesc": "Accepted"}
REJECTED = {"ResultCode": 1, "ResultDesc": "Rejected"}
C2B_PROVIDER = "mpesa_c2b"
C2B_VALIDATION_PROVIDER = "mpesa_c2b_validation"


def _event(provider: str, event_id: str, payload: dict, signature_valid: bool):
    """Persist a callback before applying it, so duplicates are harmless."""

    try:
        event, created = PaymentWebhookEvent.objects.get_or_create(
            provider=provider,
            event_id=event_id[:160],
            defaults={
                "signature_valid": signature_valid,
                "payload": redact_payload(payload),
            },
        )
    except IntegrityError:
        event = PaymentWebhookEvent.objects.get(
            provider=provider, event_id=event_id[:160]
        )
        created = False
    return event, created


def _normalise_c2b(payload) -> dict:
    if not isinstance(payload, dict):
        raise InvalidCallback("C2B callback body must be a JSON object.")
    transaction_id = str(payload.get("TransID") or "").strip()
    account = str(
        payload.get("BillRefNumber")
        or payload.get("AccountReference")
        or ""
    ).strip()
    if not transaction_id or not account:
        raise InvalidCallback("C2B callback is missing TransID or BillRefNumber.")
    try:
        amount = Decimal(str(payload.get("TransAmount") or ""))
    except (InvalidOperation, TypeError, ValueError) as exc:
        raise InvalidCallback("C2B callback amount is not a number.") from exc
    if amount <= 0:
        raise InvalidCallback("C2B callback amount must be greater than zero.")

    phone = ""
    raw_phone = payload.get("MSISDN") or payload.get("PhoneNumber") or ""
    if raw_phone:
        try:
            phone = normalise_kenyan_phone(str(raw_phone))
        except ValueError as exc:
            raise InvalidCallback(str(exc)) from exc

    return {
        "transaction_id": transaction_id,
        "account": account.upper(),
        "amount": amount,
        "phone": phone,
        "shortcode": str(payload.get("BusinessShortCode") or "").strip(),
    }


def _c2b_payment(account: str):
    return Payment.objects.filter(
        reference__iexact=account, provider=Payment.Provider.MPESA
    ).first()


def _flag_and_refund(
    payment: Payment,
    *,
    amount: Decimal | str | None,
    reason: str,
    transaction_id: str,
    kind: str,
) -> None:
    """Money arrived but cannot be applied; flag it and queue a refund."""

    _mark_for_review(payment, reason, kind=kind)
    record_security_event(
        kind=kind,
        detail=reason,
        payment=payment,
        metadata={"transaction_id": transaction_id},
    )
    try:
        create_refund(
            payment=payment,
            amount=amount,
            reason=reason[:255],
            idempotency_key=f"c2b-{transaction_id}"[:80],
            allow_unsettled=True,
            allow_excess=True,
        )
    except RefundError:
        logger.info("C2B refund already exists for %s", transaction_id)


@transaction.atomic
def process_c2b_validation(payload, *, signature_valid: bool = True) -> dict:
    """Safaricom C2B URL Registration validation response.

    A rejection here prevents the money from being accepted. Unknown account
    references, wrong amounts, wrong payer phones and a wrong shortcode are all
    rejected rather than silently booked.
    """

    data = _normalise_c2b(payload)
    event, created = _event(
        C2B_VALIDATION_PROVIDER,
        f"validate:{data['transaction_id']}",
        payload,
        signature_valid,
    )
    if not created and event.processed:
        return ACCEPTED if not event.error else REJECTED

    payment = _c2b_payment(data["account"])
    reason = ""
    if not signature_valid:
        reason = "C2B validation failed authentication."
        record_security_event(
            kind="invalid_c2b_secret",
            detail=reason,
            payment=payment,
            metadata={"transaction_id": data["transaction_id"]},
        )
    elif not settings.MPESA_C2B_ENABLED:
        reason = "C2B payments are not enabled."
    elif (
        settings.MPESA_SHORTCODE
        and data["shortcode"]
        and data["shortcode"] != settings.MPESA_SHORTCODE
    ):
        reason = "C2B callback shortcode does not match the hotel paybill."
        record_security_event(
            kind="c2b_shortcode_mismatch",
            detail=reason,
            payment=payment,
            metadata={"transaction_id": data["transaction_id"]},
        )
    elif payment is None:
        reason = "C2B account reference does not match a pending payment."
        record_security_event(
            kind="unknown_c2b_account",
            detail=reason,
            metadata={
                "transaction_id": data["transaction_id"],
                "account": data["account"],
            },
        )
    elif payment.status not in (
        Payment.Status.INITIATED,
        Payment.Status.PENDING,
    ):
        reason = "C2B account reference is no longer awaiting payment."
        record_security_event(
            kind="late_c2b_payment",
            detail=reason,
            payment=payment,
            metadata={"transaction_id": data["transaction_id"]},
        )
    else:
        reason = _mpesa_amount_error(payment, data["amount"]) or _mpesa_phone_error(
            payment, data["phone"] or None
        )
        if reason:
            record_security_event(
                kind="c2b_amount_or_phone_mismatch",
                detail=reason,
                payment=payment,
                metadata={"transaction_id": data["transaction_id"]},
            )

    event.error = reason
    event.processed = True
    event.save(update_fields=("processed", "error"))
    return REJECTED if reason else ACCEPTED


@transaction.atomic
def process_c2b_confirmation(payload, *, signature_valid: bool = True) -> dict:
    """Safaricom C2B confirmation: settle only a fully validated payment."""

    data = _normalise_c2b(payload)
    transaction_id = data["transaction_id"]
    event, created = _event(C2B_PROVIDER, transaction_id, payload, signature_valid)
    if not created and event.processed:
        return ACCEPTED

    payment = _c2b_payment(data["account"])
    if not signature_valid:
        record_security_event(
            kind="invalid_c2b_secret",
            detail="Unauthenticated C2B confirmation.",
            payment=payment,
            metadata={"transaction_id": transaction_id},
        )
        event.error = "C2B confirmation failed authentication."
    elif not settings.MPESA_C2B_ENABLED:
        event.error = "C2B payments are not enabled."
        record_security_event(
            kind="c2b_disabled",
            detail=event.error,
            payment=payment,
            metadata={"transaction_id": transaction_id},
        )
    elif (
        settings.MPESA_SHORTCODE
        and data["shortcode"]
        and data["shortcode"] != settings.MPESA_SHORTCODE
    ):
        event.error = "C2B callback shortcode does not match the hotel paybill."
        record_security_event(
            kind="c2b_shortcode_mismatch",
            detail=event.error,
            payment=payment,
            metadata={"transaction_id": transaction_id},
        )
    elif payment is None:
        event.error = "C2B account reference does not match a payment."
        record_security_event(
            kind="unknown_c2b_account",
            detail=event.error,
            metadata={
                "transaction_id": transaction_id,
                "account": data["account"],
            },
        )
    elif Payment.objects.filter(
        provider=Payment.Provider.MPESA, provider_reference=transaction_id
    ).exclude(pk=payment.pk).exists():
        event.error = f"C2B transaction {transaction_id} already belongs to another payment."
        _mark_for_review(
            payment, event.error, kind="duplicate_provider_reference"
        )
        record_security_event(
            kind="duplicate_provider_reference",
            detail=event.error,
            payment=payment,
            metadata={"transaction_id": transaction_id},
        )
    elif payment.provider_reference == transaction_id:
        # Same transaction retried before the event row was marked processed.
        event.error = ""
    elif payment.status not in (
        Payment.Status.INITIATED,
        Payment.Status.PENDING,
    ):
        event.error = "C2B money arrived after the payment was no longer payable."
        _flag_and_refund(
            payment,
            amount=data["amount"],
            reason=event.error,
            transaction_id=transaction_id,
            kind="late_c2b_payment",
        )
    else:
        amount_error = _mpesa_amount_error(payment, data["amount"])
        phone_error = _mpesa_phone_error(payment, data["phone"] or None)
        event.error = amount_error or phone_error
        if event.error:
            kind = (
                "partial_payment"
                if data["amount"] < payment.amount and not amount_error.startswith("M-Pesa callback amount is not")
                else "c2b_amount_or_phone_mismatch"
            )
            _flag_and_refund(
                payment,
                amount=data["amount"],
                reason=event.error,
                transaction_id=transaction_id,
                kind=kind,
            )
        else:
            complete_payment(
                payment=payment,
                success=True,
                provider_reference=transaction_id,
                raw_response=payload,
            )
            record_payment_event(
                event_type="webhook",
                payment=payment,
                to_status=Payment.Status.SUCCEEDED,
                reason=f"C2B payment {transaction_id} confirmed",
                metadata={"source": "c2b", "transaction_id": transaction_id},
            )

    event.processed = True
    event.save(update_fields=("processed", "error"))
    # Safaricom expects an acknowledgement even for rejected money. The event
    # log, review flag and refund queue describe what we did with it.
    return ACCEPTED


def query_stale_mpesa_payments(
    *, limit: int = 50, now=None, payment: Payment | None = None
) -> dict:
    """Daraja STK Query fallback for payments whose callback never arrived.

    Pass ``payment`` to re-query one row for the front desk. A targeted query
    skips the staleness and attempt filters, but still settles through the same
    amount, phone and duplicate-receipt checks as the scheduled job.
    """

    counts = {"queried": 0, "succeeded": 0, "failed": 0, "pending": 0, "errors": 0}
    if not is_enabled(Payment.Provider.MPESA):
        return counts

    now = now or timezone.now()
    if payment is not None:
        queryset = Payment.objects.filter(
            pk=payment.pk,
            provider=Payment.Provider.MPESA,
            status__in=(Payment.Status.INITIATED, Payment.Status.PENDING),
        ).exclude(checkout_request_id="")
    else:
        stale_minutes = max(1, settings.MPESA_QUERY_STALE_MINUTES)
        cutoff = now - timedelta(minutes=stale_minutes)
        queryset = (
            Payment.objects.filter(
                provider=Payment.Provider.MPESA,
                status__in=(Payment.Status.INITIATED, Payment.Status.PENDING),
            )
            .exclude(checkout_request_id="")
            .filter(
                Q(last_queried_at__isnull=True, updated_at__lte=cutoff)
                | Q(last_queried_at__lte=cutoff)
            )
        )
        max_attempts = settings.MPESA_QUERY_MAX_ATTEMPTS
        if max_attempts > 0:
            queryset = queryset.filter(query_attempts__lt=max_attempts)

    provider = get_provider(Payment.Provider.MPESA)
    for payment in queryset.order_by("updated_at")[:limit]:
        # Reserve the attempt before the network call so an outage cannot make
        # every job run hammer Daraja for the same checkout request.
        Payment.objects.filter(pk=payment.pk).update(
            query_attempts=F("query_attempts") + 1,
            last_queried_at=now,
        )
        counts["queried"] += 1
        try:
            result = provider.query_status(payment=payment)
        except Exception as exc:  # provider outage is not a payment failure
            counts["errors"] += 1
            record_payment_event(
                event_type="webhook",
                payment=payment,
                reason=f"STK query failed ({type(exc).__name__})",
                metadata={"source": "stk_query"},
            )
            continue

        if result.status == "succeeded":
            receipt = result.provider_reference or ""
            reason = (
                _mpesa_amount_error(payment, result.amount or None)
                or _mpesa_phone_error(payment, result.phone or None)
            )
            if not reason and not receipt:
                reason = "M-Pesa query confirmed payment without a receipt number."
            duplicate_receipt = (
                Payment.objects.filter(
                    provider=Payment.Provider.MPESA, provider_reference=receipt
                )
                .exclude(pk=payment.pk)
                .exists()
                if receipt
                else False
            )
            if duplicate_receipt:
                error = f"M-Pesa receipt {receipt} already belongs to another payment."
                counts["errors"] += 1
                with transaction.atomic():
                    _mark_for_review(
                        payment, error, kind="duplicate_provider_reference"
                    )
                    record_security_event(
                        kind="duplicate_provider_reference",
                        detail=error,
                        payment=payment,
                        metadata={"transaction_id": receipt},
                    )
                continue
            if reason:
                counts["errors"] += 1
                _flag_and_refund(
                    payment,
                    amount=result.amount or payment.amount,
                    reason=reason,
                    transaction_id=receipt or payment.reference,
                    kind="stk_query_mismatch",
                )
                continue
            complete_payment(
                payment=payment,
                success=True,
                provider_reference=receipt,
                raw_response=result.raw_response,
            )
            record_payment_event(
                event_type="webhook",
                payment=payment,
                to_status=Payment.Status.SUCCEEDED,
                reason=f"STK query confirmed {receipt}",
                metadata={"source": "stk_query", "transaction_id": receipt},
            )
            counts["succeeded"] += 1
        elif result.status == "failed":
            complete_payment(
                payment=payment,
                success=False,
                failure_code=result.failure_code or "failed",
                failure_message=result.failure_message or "M-Pesa query failed.",
                raw_response=result.raw_response,
            )
            counts["failed"] += 1
        elif result.status == "pending":
            counts["pending"] += 1
            record_payment_event(
                event_type="webhook",
                payment=payment,
                reason=result.message or "STK query found no result yet",
                metadata={"source": "stk_query", "attempt": payment.query_attempts + 1},
            )
        else:
            counts["errors"] += 1
            record_payment_event(
                event_type="webhook",
                payment=payment,
                reason=result.failure_message or "STK query was inconclusive",
                metadata={"source": "stk_query"},
            )
    return counts
