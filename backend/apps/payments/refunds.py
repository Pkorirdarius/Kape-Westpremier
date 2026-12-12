"""Refund calculations and settlement.

The server calculates every amount. A client may request a full or partial
refund but never supplies the settled payment amount or a price. A refund only
moves the payment to `refunded`/`partially_refunded` once the provider (or an
authorised finance user) confirms that the money was actually returned.
"""

from __future__ import annotations

from datetime import date, datetime, time, timedelta
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

from django.conf import settings
from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from apps.common.audit import record_audit
from apps.common.context import get_current_user
from apps.common.errors import PublicError
from apps.common.utils import unique_reference

from .models import Payment, PaymentEvent, Refund
from .providers.registry import get_provider
from .sanitize import redact_payload
from .transitions import record_payment_event, transition


class RefundError(PublicError):
    """A refund validation error with a curated, finance-facing message."""


def _as_amount(value) -> Decimal:
    try:
        amount = Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError) as exc:
        raise RefundError("Enter a valid refund amount.") from exc
    if amount <= 0:
        raise RefundError("Refund amount must be greater than zero.")
    return amount


def refunded_total(payment: Payment) -> Decimal:
    """Sum settled and pending refunds; failed attempts do not reserve money."""

    result = (
        Refund.objects.filter(payment=payment)
        .exclude(status=Refund.Status.FAILED)
        .aggregate(total=Sum("amount"))
        .get("total")
    )
    return result or Decimal("0")


def available_for_refund(payment: Payment) -> Decimal:
    if payment.status not in (
        Payment.Status.SUCCEEDED,
        Payment.Status.PARTIALLY_REFUNDED,
    ):
        return Decimal("0")
    return max(Decimal("0"), payment.amount - refunded_total(payment))


def _checkin_moment(checkin) -> datetime:
    """Booking check-in is a date; the policy compares it with a timestamp."""

    if isinstance(checkin, datetime):
        return checkin
    if isinstance(checkin, date):
        value = datetime.combine(checkin, time.min)
        return timezone.make_aware(value) if settings.USE_TZ else value
    raise RefundError("Enter a valid check-in date.")


def cancellation_refund_amount(
    payment: Payment, *, checkin, now=None, communicated: bool = True
) -> Decimal:
    """Server-computed refund under the hotel's 24-hour cancellation rule.

    Free until 24 hours before check-in; 50% of the amount paid when the guest
    communicates a cancellation inside that window; no-show after check-in gets
    nothing. `communicated` is a staff decision and defaults to True because a
    guest who reaches this path has made contact.
    """

    now = now or timezone.now()
    checkin_at = _checkin_moment(checkin)
    booking = getattr(payment, "booking", None)
    cutoff_hours = getattr(booking, "cancellation_cutoff_hours", 24) or 24
    cutoff = checkin_at - timedelta(hours=cutoff_hours)
    available = available_for_refund(payment)
    if now >= checkin_at or not communicated:
        return Decimal("0.00")
    if now <= cutoff:
        return available
    half = (available * Decimal("0.5")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return half


@transaction.atomic
def create_refund(
    *,
    payment: Payment,
    amount=None,
    reason: str,
    actor=None,
    idempotency_key: str | None = None,
    auto_settle: bool = False,
    allow_unsettled: bool = False,
    allow_excess: bool = False,
    policy_checkin=None,
) -> Refund:
    """Create a refund for a settled payment and optionally settle it.

    `allow_unsettled` is only for money that arrived by C2B against a payment
    that was never confirmed. It records the return without pretending the
    payment itself was ever settled.
    """

    payment = Payment.objects.select_for_update().get(pk=payment.pk)
    if idempotency_key:
        existing = Refund.objects.filter(idempotency_key=idempotency_key).first()
        if existing is not None:
            return existing

    settled = (
        Payment.Status.SUCCEEDED,
        Payment.Status.PARTIALLY_REFUNDED,
    )
    if payment.status not in settled and not allow_unsettled:
        raise RefundError("This payment has no amount available to refund.")

    available = available_for_refund(payment) if payment.status in settled else Decimal("0")
    if amount is None:
        if policy_checkin is not None:
            refund_amount = cancellation_refund_amount(payment, checkin=policy_checkin)
            if refund_amount <= 0:
                raise RefundError("No refund applies under the cancellation policy.")
        else:
            if available <= 0:
                raise RefundError("This payment has no amount available to refund.")
            refund_amount = available
    else:
        refund_amount = _as_amount(amount)
    if available and refund_amount > available and not allow_excess:
        raise RefundError(
            f"Only {available} {payment.currency} is available to refund."
        )

    actor = actor or get_current_user()
    reason = (reason or "").strip()[:255]
    if not reason:
        raise RefundError("Give a reason for the refund.")

    refund = Refund.objects.create(
        reference=unique_reference(Refund, "RFD", length=8),
        payment=payment,
        amount=refund_amount,
        currency=payment.currency,
        reason=reason,
        status=Refund.Status.PENDING,
        idempotency_key=idempotency_key,
        initiated_by=actor if getattr(actor, "is_authenticated", False) else None,
    )
    record_payment_event(
        event_type=PaymentEvent.EventType.REFUND,
        payment=payment,
        to_status=payment.status,
        reason=f"Refund {refund.reference} created: {reason}",
        actor=actor,
        metadata={
            "refund_reference": refund.reference,
            "amount": str(refund_amount),
            "currency": payment.currency,
        },
    )
    record_audit(
        "payment.refund.created",
        actor=actor,
        entity_type="refund",
        entity_id=refund.reference,
        metadata={"payment": payment.reference, "amount": str(refund_amount)},
    )
    if auto_settle:
        return settle_refund(refund, actor=actor)
    return refund


@transaction.atomic
def settle_refund(
    refund: Refund,
    *,
    provider_reference: str = "",
    raw_response: dict | None = None,
    actor=None,
) -> Refund:
    """Confirm money was returned and update the payment's refund status."""

    refund = Refund.objects.select_for_update().get(pk=refund.pk)
    if refund.status != Refund.Status.PENDING:
        return refund
    payment = Payment.objects.select_for_update().get(pk=refund.payment_id)
    actor = actor or get_current_user()

    refund.status = Refund.Status.SUCCEEDED
    refund.provider_reference = provider_reference or refund.provider_reference
    if raw_response:
        refund.raw_response = redact_payload(raw_response)
    refund.save(
        update_fields=("status", "provider_reference", "raw_response", "updated_at")
    )

    settled = (
        Payment.Status.SUCCEEDED,
        Payment.Status.PARTIALLY_REFUNDED,
    )
    if payment.status in settled:
        remaining = payment.amount - refunded_total(payment)
        target = (
            Payment.Status.REFUNDED
            if remaining <= 0
            else Payment.Status.PARTIALLY_REFUNDED
        )
        transition(
            payment,
            target,
            actor=actor,
            reason=f"Refund {refund.reference} settled",
            metadata={"refund": refund.reference, "amount": str(refund.amount)},
            set_fields={"refunded_at": timezone.now()} if remaining <= 0 else {},
        )
        to_status = target
    else:
        # C2B money can arrive against a payment that never settled. Record the
        # return, but do not claim the payment itself was paid and refunded.
        to_status = payment.status
    record_payment_event(
        event_type=PaymentEvent.EventType.REFUND,
        payment=payment,
        to_status=to_status,
        reason=f"Refund {refund.reference} settled by provider",
        actor=actor,
        metadata={"refund": refund.reference, "amount": str(refund.amount)},
    )
    return refund


@transaction.atomic
def fail_refund(refund: Refund, *, reason: str, actor=None) -> Refund:
    refund = Refund.objects.select_for_update().get(pk=refund.pk)
    if refund.status != Refund.Status.PENDING:
        return refund
    refund.status = Refund.Status.FAILED
    refund.failure_message = reason[:255]
    refund.save(update_fields=("status", "failure_message", "updated_at"))
    record_payment_event(
        event_type=PaymentEvent.EventType.REFUND,
        payment=Payment.objects.get(pk=refund.payment_id),
        to_status=Refund.Status.FAILED,
        reason=f"Refund {refund.reference} failed: {reason}",
        actor=actor,
        metadata={"refund": refund.reference},
    )
    return refund


@transaction.atomic
def request_provider_refund(refund: Refund, *, actor=None) -> Refund:
    """Ask the configured provider to refund, or leave it for finance.

    No money is marked returned when the adapter reports `manual`/`failed`.
    """

    refund = Refund.objects.select_for_update().get(pk=refund.pk)
    if refund.status != Refund.Status.PENDING:
        return refund
    payment = Payment.objects.select_for_update().get(pk=refund.payment_id)
    if payment.provider == Payment.Provider.CARD and (
        not settings.CARD_REFUNDS_VIA_API
        or settings.CARD_GATEWAY.strip().lower() == "stub"
    ):
        # Card refunds are opt-in. Without an explicitly configured gateway the
        # refund stays in the finance queue; no money is marked returned.
        record_payment_event(
            event_type=PaymentEvent.EventType.REFUND,
            payment=payment,
            reason=f"Refund {refund.reference} requires manual settlement",
            actor=actor,
            metadata={"refund": refund.reference, "provider": payment.provider},
        )
        return refund
    try:
        result = get_provider(payment.provider).refund(
            payment=payment,
            amount=refund.amount,
            reason=refund.reason,
        )
    except Exception as exc:  # a provider outage must not lose the refund record
        record_payment_event(
            event_type=PaymentEvent.EventType.REFUND,
            payment=payment,
            reason=f"Provider refund error ({type(exc).__name__}); finance must settle",
            actor=actor,
            metadata={"refund": refund.reference, "provider": payment.provider},
        )
        return refund
    if result.status == "succeeded" and result.ok:
        return settle_refund(
            refund,
            provider_reference=result.provider_reference,
            raw_response=result.raw_response,
            actor=actor,
        )
    if result.status == "failed":
        return fail_refund(
            refund,
            reason=result.failure_message or "The provider rejected the refund.",
            actor=actor,
        )
    # Manual queue: finance settles with evidence from the bank/gateway statement.
    record_payment_event(
        event_type=PaymentEvent.EventType.REFUND,
        payment=payment,
        reason=f"Refund {refund.reference} requires manual settlement",
        actor=actor,
        metadata={"refund": refund.reference, "provider": payment.provider},
    )
    return refund
