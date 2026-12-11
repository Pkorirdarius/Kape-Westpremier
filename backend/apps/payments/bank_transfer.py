from __future__ import annotations

import logging
from datetime import timedelta

from django.conf import settings
from django.utils import timezone

from apps.bookings.models import Booking, BookingStatus
from apps.bookings.services.bookings import expire_stale_holds
from apps.payments.models import Payment
from apps.payments.transitions import transition

from apps.notifications.services import send_sms, send_templated_email

logger = logging.getLogger(__name__)


def _bank_context(payment: Payment) -> dict:
    booking = payment.booking
    from apps.payments.providers.card import BankTransferProvider

    bank = BankTransferProvider().instructions()
    return {
        "payment": payment,
        "booking": booking,
        "bank": bank,
        "reference": booking.reference if booking else payment.reference,
        "hold_expires_at": booking.hold_expires_at if booking else None,
        "hours_left": None,
    }


def notify_bank_transfer_instructions(payment: Payment) -> None:
    booking = payment.booking
    if not booking:
        return
    context = _bank_context(payment)
    send_templated_email(
        subject=f"Bank transfer details for booking {booking.reference}",
        to=[booking.email],
        template_txt="emails/bank_transfer_instructions.txt",
        template_html="emails/bank_transfer_instructions.html",
        context=context,
    )
    if booking.phone:
        send_sms(
            kind="bank_transfer_instructions",
            recipient=booking.phone,
            message=(
                f"{settings.HOTEL['NAME']}: pay KES {int(payment.amount)} to {context['bank'].get('bank_name','our bank')} "
                f"using booking reference {booking.reference} as narration."
            ),
            entity=payment,
        )


def notify_bank_transfer_reminder(payment: Payment) -> None:
    booking = payment.booking
    if not booking:
        return
    context = _bank_context(payment)
    if booking.hold_expires_at:
        delta = booking.hold_expires_at - timezone.now()
        context["hours_left"] = max(1, int(delta.total_seconds() // 3600))
    send_templated_email(
        subject=f"Reminder: complete your {settings.HOTEL['NAME']} bank transfer ({booking.reference})",
        to=[booking.email],
        template_txt="emails/bank_transfer_reminder.txt",
        template_html="emails/bank_transfer_reminder.html",
        context=context,
    )
    if booking.phone:
        send_sms(
            kind="bank_transfer_reminder",
            recipient=booking.phone,
            message=(
                f"{settings.HOTEL['NAME']} reminder: booking {booking.reference} is waiting for bank transfer. "
                f"Use {booking.reference} as narration before the hold expires."
            ),
            entity=payment,
        )


def notify_bank_transfer_expired(payment: Payment) -> None:
    booking = payment.booking
    if not booking:
        return
    context = _bank_context(payment)
    send_templated_email(
        subject=f"Booking hold expired ({booking.reference})",
        to=[booking.email],
        template_txt="emails/bank_transfer_expired.txt",
        template_html="emails/bank_transfer_expired.html",
        context=context,
    )
    if booking.phone:
        send_sms(
            kind="bank_transfer_expired",
            recipient=booking.phone,
            message=(
                f"{settings.HOTEL['NAME']}: the payment window for booking {booking.reference} has expired. Please book again if you still need the room."
            ),
            entity=payment,
        )


def notify_bank_transfer_proof_received(payment: Payment) -> None:
    booking = payment.booking
    if not booking:
        return
    staff = [getattr(settings, "FRONTDESK_EMAIL", "") or getattr(settings, "DEFAULT_FROM_EMAIL", "")]
    staff = [email for email in staff if email]
    if not staff:
        return
    send_templated_email(
        subject=f"Bank proof uploaded for {booking.reference}",
        to=staff,
        template_txt="emails/bank_transfer_proof_staff.txt",
        template_html="emails/bank_transfer_proof_staff.html",
        context={"payment": payment, "booking": booking},
    )


def send_bank_transfer_reminders() -> int:
    """Remind guests before a bank-transfer hold expires."""

    now = timezone.now()
    reminder_hours = max(1, int(getattr(settings, "BANK_REMINDER_HOURS_BEFORE_EXPIRY", 6)))
    window_end = now + timedelta(hours=reminder_hours)
    qs = (
        Payment.objects.filter(
            provider=Payment.Provider.BANK_TRANSFER,
            status=Payment.Status.PENDING,
            bank_reminder_sent_at__isnull=True,
            booking__status=BookingStatus.PENDING_PAYMENT,
            booking__hold_expires_at__gt=now,
            booking__hold_expires_at__lte=window_end,
        )
        .select_related("booking")
        .order_by("booking__hold_expires_at")
    )
    count = 0
    for payment in qs:
        try:
            notify_bank_transfer_reminder(payment)
        except Exception:
            logger.exception("Bank transfer reminder failed for %s", payment.reference)
            continue
        payment.bank_reminder_sent_at = now
        payment.save(update_fields=("bank_reminder_sent_at", "updated_at"))
        count += 1
    return count


def expire_bank_transfer_payments(*, batch_size: int = 200) -> int:
    """Expire pending bank payments whose booking hold expired, then release rooms."""

    now = timezone.now()
    qs = (
        Payment.objects.filter(
            provider=Payment.Provider.BANK_TRANSFER,
            status=Payment.Status.PENDING,
            booking__status=BookingStatus.PENDING_PAYMENT,
            booking__hold_expires_at__lte=now,
        )
        .select_related("booking")
        .order_by("booking__hold_expires_at")[:batch_size]
    )
    count = 0
    for payment in qs:
        transition(
            payment,
            Payment.Status.EXPIRED,
            reason="Bank transfer window expired",
            metadata={"source": "expiry_job"},
            set_fields={"failure_code": "expired", "failure_message": "The bank transfer window expired."},
        )
        try:
            notify_bank_transfer_expired(payment)
        except Exception:
            logger.exception("Bank transfer expiry notification failed for %s", payment.reference)
        count += 1

    # Release rooms/bookings after payment rows are marked expired.
    expire_stale_holds(batch_size=batch_size)
    return count
