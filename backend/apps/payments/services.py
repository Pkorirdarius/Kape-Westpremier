from __future__ import annotations

import logging
import uuid
from decimal import Decimal

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.bookings.models import Booking, BookingStatus
from apps.bookings.state import transition_booking
from apps.common.utils import normalise_kenyan_phone, unique_reference

from .models import Payment, PaymentEvent, PaymentWebhookEvent
from .providers.base import ProviderResult
from .providers.registry import (
    PROVIDERS,
    ProviderDisabled,
    get_provider,
    is_enabled,
)
from .refunds import (
    RefundError,
    available_for_refund,
    create_refund,
    fail_refund,
    refunded_total,
    request_provider_refund,
    settle_refund,
)
from .sanitize import mask_phone, redact_payload
from .transitions import (
    IllegalTransition,
    record_payment_event,
    record_security_event,
    transition,
)

logger = logging.getLogger(__name__)

# Kept as an alias for older imports; providers are selected through the registry.
_redact = redact_payload


class PaymentError(ValueError):
    pass


class InvalidCallback(ValueError):
    """The provider payload is not shaped like the callback we expect."""


def _provider_or_error(method: str):
    """Translate a disabled/unknown provider into a guest-safe error."""

    try:
        return get_provider(method)
    except ProviderDisabled as exc:
        raise PaymentError(str(exc)) from exc


def _persist_result(payment: Payment, result: ProviderResult) -> Payment:
    """Persist an initiation result through the audited transition service."""

    target = Payment.Status.PENDING if result.ok else Payment.Status.FAILED
    fields = {
        "provider_reference": result.provider_reference,
        "checkout_request_id": result.checkout_request_id,
        "merchant_request_id": result.merchant_request_id,
        "failure_code": result.failure_code,
        "failure_message": result.failure_message or result.message,
        "raw_request": _redact(result.raw_request),
        "raw_response": _redact(result.raw_response),
        "redirect_url": result.redirect_url,
    }
    return transition(
        payment,
        target,
        reason="Payment initiated" if result.ok else "Payment provider rejected request",
        set_fields=fields,
        metadata={"provider": payment.provider, "sandbox": result.sandbox},
    ).payment


@transaction.atomic
def initiate_booking_payment(
    *,
    booking,
    method: str,
    phone: str = "",
    idempotency_key: str | None = None,
) -> Payment:
    if method not in Payment.Provider.values or not is_enabled(method):
        raise PaymentError("That payment method is not available.")
    if booking.status not in (
        BookingStatus.HELD,
        BookingStatus.PENDING_PAYMENT,
    ):
        raise PaymentError("This booking is not awaiting payment.")

    if idempotency_key:
        existing = Payment.objects.filter(idempotency_key=idempotency_key).first()
        if existing is not None:
            return existing

    normalised_phone = ""
    if phone:
        normalised_phone = normalise_kenyan_phone(phone)

    payment = Payment.objects.create(
        reference=unique_reference(Payment, "PAY", length=8),
        purpose=Payment.Purpose.ROOM_BOOKING,
        booking=booking,
        amount=booking.total,
        currency=booking.currency,
        provider=method,
        status=Payment.Status.INITIATED,
        phone=mask_phone(normalised_phone),
        idempotency_key=idempotency_key,
    )
    record_payment_event(
        event_type=PaymentEvent.EventType.INITIATED,
        payment=payment,
        to_status=Payment.Status.INITIATED,
        reason="Payment request created by guest",
        metadata={
            "purpose": payment.purpose,
            "provider": payment.provider,
            "amount": str(payment.amount),
            "currency": payment.currency,
        },
    )

    if booking.status == BookingStatus.HELD:
        transition_booking(
            booking,
            BookingStatus.PENDING_PAYMENT,
            reason=f"{payment.get_provider_display()} payment initiated",
        )

    if method == Payment.Provider.MPESA:
        from apps.bookings.services.bookings import extend_hold_for_payment
        from apps.common.models import HotelSetting

        settings_obj = HotelSetting.load()
        extend_hold_for_payment(booking, settings_obj.hold_ttl_minutes)

    if method == Payment.Provider.BANK_TRANSFER:
        from apps.bookings.services.bookings import extend_hold_for_bank_transfer

        extend_hold_for_bank_transfer(booking)
        payment = _persist_result(
            payment,
            _provider_or_error(method).initiate(
                payment=payment, phone=normalised_phone
            ),
        )
        try:
            from .bank_transfer import notify_bank_transfer_instructions

            notify_bank_transfer_instructions(payment)
        except Exception:
            logger.exception("Bank transfer instruction notification failed for %s", payment.reference)
        return payment

    try:
        result = _provider_or_error(method).initiate(
            payment=payment, phone=normalised_phone
        )
    except Exception as exc:  # provider failure must not 500 the booking
        logger.warning("Payment provider error: %s", type(exc).__name__)
        result = ProviderResult(
            ok=False,
            status="failed",
            failure_code="provider_error",
            failure_message="The payment provider is unavailable. Please try again.",
        )
    return _persist_result(payment, result)


@transaction.atomic
def initiate_gym_payment(
    *,
    gym_pass,
    method: str,
    phone: str = "",
    idempotency_key: str | None = None,
) -> Payment:
    if method not in (
        Payment.Provider.MPESA,
        Payment.Provider.CARD,
    ) or not is_enabled(method):
        raise PaymentError("That payment method is not available for day passes.")
    if idempotency_key:
        existing = Payment.objects.filter(idempotency_key=idempotency_key).first()
        if existing is not None:
            return existing

    normalised_phone = normalise_kenyan_phone(phone) if phone else ""
    payment = Payment.objects.create(
        reference=unique_reference(Payment, "PAY", length=8),
        purpose=Payment.Purpose.GYM_DAY_PASS,
        gym_pass=gym_pass,
        amount=gym_pass.amount,
        provider=method,
        status=Payment.Status.INITIATED,
        phone=mask_phone(normalised_phone),
        idempotency_key=idempotency_key,
    )
    record_payment_event(
        event_type=PaymentEvent.EventType.INITIATED,
        payment=payment,
        to_status=Payment.Status.INITIATED,
        reason="Day-pass payment request created by guest",
        metadata={
            "purpose": payment.purpose,
            "provider": payment.provider,
            "amount": str(payment.amount),
            "currency": payment.currency,
        },
    )
    try:
        result = _provider_or_error(method).initiate(
            payment=payment, phone=normalised_phone
        )
    except Exception as exc:
        logger.warning("Gym payment provider error: %s", type(exc).__name__)
        result = ProviderResult(
            ok=False,
            status="failed",
            failure_code="provider_error",
            failure_message="The payment provider is unavailable. Please try again.",
        )
    return _persist_result(payment, result)


@transaction.atomic
def complete_payment(
    *,
    payment: Payment,
    success: bool,
    provider_reference: str = "",
    failure_code: str = "",
    failure_message: str = "",
    raw_response: dict | None = None,
) -> Payment:
    current = Payment.objects.get(pk=payment.pk)
    settled = (
        Payment.Status.SUCCEEDED,
        Payment.Status.PARTIALLY_REFUNDED,
        Payment.Status.REFUNDED,
    )
    if current.status in settled:
        return current
    if current.status == Payment.Status.FAILED:
        if success:
            reason = "Payment succeeded after the earlier attempt had failed."
            _mark_for_review(current, reason, kind="late_payment")
        return current

    if not success:
        if current.status == Payment.Status.CANCELLED:
            return current
        fields = {
            "failure_code": failure_code or "failed",
            "failure_message": failure_message or "Payment was not completed.",
        }
        if raw_response:
            fields["raw_response"] = _redact(raw_response)
        return transition(
            current,
            Payment.Status.FAILED,
            reason="Provider reported a failed payment",
            set_fields=fields,
            metadata={"provider": current.provider},
        ).payment

    fields = {"paid_at": timezone.now()}
    if provider_reference:
        fields["provider_reference"] = provider_reference
    if raw_response:
        fields["raw_response"] = _redact(raw_response)
    result = transition(
        current,
        Payment.Status.SUCCEEDED,
        reason="Payment confirmed by provider",
        set_fields=fields,
        metadata={"provider": current.provider},
    )
    payment = result.payment
    if not result.changed:
        # Duplicate callback: never re-confirm or re-notify the booking.
        return payment

    if payment.booking_id:
        booking = Booking.objects.select_for_update().get(pk=payment.booking_id)
        if booking.status == BookingStatus.HELD:
            # A provider callback can arrive before the initiate step persisted
            # pending_payment (for example when a retry races a webhook).
            transition_booking(
                booking,
                BookingStatus.PENDING_PAYMENT,
                reason="Payment received",
            )
        if booking.status in (
            BookingStatus.PENDING_PAYMENT,
            BookingStatus.EXPIRED,
        ):
            from apps.bookings.services.bookings import secure_inventory_for_paid_booking

            if secure_inventory_for_paid_booking(booking):
                transition_booking(
                    booking,
                    BookingStatus.PENDING_CONFIRMATION,
                    reason="Payment received",
                )
            else:
                reason = "Paid booking could not retain or replace inventory."
                _mark_for_review(payment, reason, kind="inventory_unavailable")
                _create_late_refund(payment, reason)
        elif booking.status not in (
            BookingStatus.PENDING_CONFIRMATION,
            BookingStatus.CONFIRMED,
        ):
            reason = "Payment received after the booking was no longer payable."
            _mark_for_review(payment, reason, kind="late_payment")
            _create_late_refund(payment, reason)
    elif payment.gym_pass_id:
        gym_pass = payment.gym_pass
        if gym_pass.status in (
            gym_pass.Status.CANCELLED,
            gym_pass.Status.EXPIRED,
        ):
            reason = "Gym day pass payment arrived after the pass was cancelled or expired."
            _mark_for_review(payment, reason, kind="late_payment")
            _create_late_refund(payment, reason)
        elif gym_pass.status != gym_pass.Status.CONFIRMED:
            gym_pass.status = gym_pass.Status.CONFIRMED
            gym_pass.paid_at = payment.paid_at
            gym_pass.payment_reference = payment.reference
            if gym_pass.qr_token is None:
                gym_pass.qr_token = uuid.uuid4()
            gym_pass.save()
            from apps.notifications.services import notify_gym_pass

            notify_gym_pass(gym_pass)
    return payment


def _create_late_refund(payment: Payment, reason: str) -> None:
    """Flag late money for refund; finance settles it with bank evidence."""

    try:
        create_refund(
            payment=payment,
            reason=reason[:255],
            idempotency_key=f"late-{payment.reference}",
        )
    except RefundError:
        logger.info("Late payment already has a refund: %s", payment.reference)


def _mark_for_review(
    payment: Payment,
    reason: str,
    *,
    kind: str = "late_payment",
    metadata: dict | None = None,
) -> Payment:
    """Flag money that arrived after the booking/pass stopped being payable."""

    payment = Payment.objects.select_for_update().get(pk=payment.pk)
    payment.requires_review = True
    payment.review_reason = reason
    payment.save(update_fields=("requires_review", "review_reason", "updated_at"))
    record_security_event(
        kind=kind,
        detail=reason,
        payment=payment,
        metadata={"payment": payment.reference, **(metadata or {})},
    )
    try:
        from apps.notifications.services import notify_payment_review

        notify_payment_review(payment, reason=reason)
    except Exception:  # notifications must never roll back a payment
        logger.exception("Payment review notification failed for %s", payment.reference)
    return payment


FINAL_PAYMENT_STATUSES = (
    Payment.Status.SUCCEEDED,
    Payment.Status.FAILED,
    Payment.Status.CANCELLED,
    Payment.Status.EXPIRED,
    Payment.Status.REFUNDED,
    Payment.Status.PARTIALLY_REFUNDED,
)


def refresh_payment_status(payment: Payment) -> dict:
    """Re-check one payment with its provider for front-desk staff.

    Only the provider adapters' normal verification paths may settle a payment;
    this helper never marks money as received on its own. Bank transfers stay a
    manual desk confirmation against the bank statement.
    """

    before = payment.status
    if before in FINAL_PAYMENT_STATUSES:
        return {
            "outcome": "final",
            "changed": False,
            "status": before,
            "message": "This payment is already final.",
        }
    if payment.provider == Payment.Provider.BANK_TRANSFER:
        return {
            "outcome": "manual",
            "changed": False,
            "status": before,
            "message": (
                "Check the bank statement, then confirm the transfer from the "
                "bank transfer queue."
            ),
        }
    try:
        if payment.provider == Payment.Provider.MPESA:
            from .mpesa import query_stale_mpesa_payments

            counts = query_stale_mpesa_payments(payment=payment)
            outcome = "error" if counts["errors"] else "queried"
            message = (
                "M-Pesa could not be queried. Try again or confirm from the bank."
                if counts["errors"]
                else "M-Pesa status refreshed."
            )
        elif payment.provider == Payment.Provider.CARD:
            from .card import verify_card_payment

            result = verify_card_payment(payment, source="staff")
            outcome = result.get("outcome", "pending")
            message = result.get("reason") or "Card status refreshed."
        else:
            return {
                "outcome": "unsupported",
                "changed": False,
                "status": before,
                "message": "This payment method cannot be queried.",
            }
    except ProviderDisabled as exc:
        return {
            "outcome": "disabled",
            "changed": False,
            "status": before,
            "message": str(exc),
        }

    payment.refresh_from_db()
    return {
        "outcome": outcome,
        "changed": payment.status != before,
        "status": payment.status,
        "message": message,
    }


def _mpesa_amount_error(payment: Payment, raw_amount) -> str:
    """Return a human-readable error when a callback's amount is not trusted."""

    if raw_amount is None:
        return "M-Pesa callback did not include the paid amount."
    try:
        amount = Decimal(str(raw_amount))
    except (ArithmeticError, ValueError):
        return "M-Pesa callback amount is not a number."
    if amount != payment.amount:
        return (
            f"M-Pesa callback amount {amount} does not match the expected "
            f"{payment.amount}."
        )
    return ""


def _mpesa_phone_error(payment: Payment, raw_phone) -> str:
    """Return an error when a callback names a different payer phone.

    Older sandbox callbacks omit PhoneNumber; absence is not a mismatch. When
    the field is present it must normalise to the phone stored on the payment.
    """

    if raw_phone in (None, ""):
        return ""
    try:
        normalised = normalise_kenyan_phone(str(raw_phone))
    except ValueError:
        return "M-Pesa callback phone number is not a valid Kenyan mobile number."
    # Only a masked phone is stored. Compare the four digits retained on the
    # Payment rather than keeping a second copy of the full number.
    if payment.phone and normalised[-4:] not in payment.phone:
        return "M-Pesa callback phone number does not match the payer."
    return ""


@transaction.atomic
def process_mpesa_callback(payload: dict, *, signature_valid: bool = True) -> PaymentWebhookEvent:
    """Idempotent M-Pesa callback processing.

    Safaricom does not sign callbacks, so the view validates the shared secret
    and optional IP allowlist before calling this function. The event is stored
    with a unique key before processing so repeated callbacks are harmless.
    The shape and amount are checked against the stored payment: a forged or
    corrupted success callback can never mark a booking as paid.
    """

    if not isinstance(payload, dict):
        raise InvalidCallback("Callback body must be a JSON object.")
    body = payload.get("Body")
    if not isinstance(body, dict):
        raise InvalidCallback("Callback is missing the Body object.")
    callback = body.get("stkCallback")
    if not isinstance(callback, dict):
        raise InvalidCallback("Callback is missing Body.stkCallback.")

    checkout_id = callback.get("CheckoutRequestID")
    if not isinstance(checkout_id, str) or not checkout_id.strip():
        raise InvalidCallback("Callback is missing CheckoutRequestID.")
    if "ResultCode" not in callback:
        raise InvalidCallback("Callback is missing ResultCode.")

    checkout_id = checkout_id.strip()
    result_code = str(callback.get("ResultCode")).strip()
    event_id = f"{checkout_id}:{result_code}"

    try:
        event, created = PaymentWebhookEvent.objects.get_or_create(
            provider=Payment.Provider.MPESA,
            event_id=event_id,
            defaults={
                "signature_valid": signature_valid,
                "payload": _redact(payload),
            },
        )
    except IntegrityError:
        event = PaymentWebhookEvent.objects.get(
            provider=Payment.Provider.MPESA, event_id=event_id
        )
        created = False

    if not created and event.processed:
        return event

    if not signature_valid:
        record_security_event(
            kind="invalid_callback_secret",
            detail=f"Unauthenticated M-Pesa callback for {checkout_id}",
            metadata={"checkout_request_id": checkout_id},
        )
        event.error = "Callback authentication failed."
        event.processed = True
        event.save(update_fields=("processed", "error"))
        return event

    payment = Payment.objects.filter(checkout_request_id=checkout_id).first()
    if payment is None or payment.provider != Payment.Provider.MPESA:
        record_security_event(
            kind="unknown_checkout_request",
            detail="M-Pesa callback did not match a pending payment",
            metadata={"checkout_request_id": checkout_id},
        )
        event.error = "No payment matches this checkout request."
        event.save(update_fields=("error",))
        return event

    metadata = {
        item.get("Name"): item.get("Value")
        for item in callback.get("CallbackMetadata", {}).get("Item", [])
        if isinstance(item, dict)
    }
    receipt = str(metadata.get("MpesaReceiptNumber") or "")

    if result_code == "0":
        amount_error = _mpesa_amount_error(payment, metadata.get("Amount"))
        phone_error = _mpesa_phone_error(payment, metadata.get("PhoneNumber"))
        if amount_error or phone_error:
            error = amount_error or phone_error
            event.error = error
            event.processed = True
            event.save(update_fields=("processed", "error"))
            _mark_for_review(payment, error, kind="amount_or_phone_mismatch")
            record_security_event(
                kind="amount_or_phone_mismatch",
                detail=error,
                payment=payment,
                metadata={"payment": payment.reference},
            )
            return event
        if not receipt:
            event.error = "M-Pesa callback did not include a receipt number."
            event.processed = True
            event.save(update_fields=("processed", "error"))
            return event
        duplicate = (
            Payment.objects.filter(
                provider=Payment.Provider.MPESA, provider_reference=receipt
            )
            .exclude(pk=payment.pk)
            .exists()
        )
        if duplicate:
            error = f"M-Pesa receipt {receipt} already belongs to another payment."
            event.error = error
            event.processed = True
            event.save(update_fields=("processed", "error"))
            _mark_for_review(payment, error, kind="duplicate_provider_reference")
            record_security_event(
                kind="duplicate_provider_reference",
                detail=error,
                payment=payment,
                metadata={"receipt": receipt},
            )
            return event
        complete_payment(
            payment=payment,
            success=True,
            provider_reference=receipt,
            raw_response=payload,
        )
        event.processed = True
    else:
        failure_messages = {
            "1032": "The payment was cancelled on your phone.",
            "1037": "The M-Pesa request timed out. Please try again.",
            "1": "There were insufficient funds in the M-Pesa account.",
            "2001": "The M-Pesa PIN was entered incorrectly.",
        }
        complete_payment(
            payment=payment,
            success=False,
            failure_code=result_code,
            failure_message=failure_messages.get(
                result_code,
                callback.get("ResultDesc") or "The payment was not completed.",
            ),
            raw_response=payload,
        )
        event.processed = True

    event.error = ""
    event.save(update_fields=("processed", "error"))
    return event
