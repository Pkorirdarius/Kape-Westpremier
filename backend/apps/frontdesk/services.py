from __future__ import annotations

from datetime import timedelta
from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.utils import timezone

from apps.bookings.models import Booking, BookingStatus, BookingStatusEvent
from apps.bookings.state import restore_booking_status, transition_booking
from apps.common.audit import record_audit
from apps.common.errors import PublicError
from apps.common.models import AuditLog, HotelSetting
from apps.common.utils import as_kes_int
from apps.facilities.models import (
    ConferenceEnquiry,
    GymDayPass,
    TableBooking,
)
from apps.payments.models import Payment, PaymentEvent
from apps.payments.transitions import record_payment_event, transition

from .models import BookingAlertAck, DeskAction

# A booking is "new" for the first ten minutes after it is placed, whether or
# not the front desk has already acted on it.
NEW_BOOKING_ALERT_MINUTES = 10


class ActionError(PublicError):
    """A front-desk validation error with a curated, staff-facing message."""


def _latest_pending_event(booking: Booking):
    return (
        BookingStatusEvent.objects.filter(
            booking=booking,
            to_status__in=(
                BookingStatus.PENDING_PAYMENT,
                BookingStatus.PENDING_CONFIRMATION,
            ),
        )
        .order_by("-created_at")
        .first()
    )


def _deadline(created_at, minutes: int):
    return created_at + timedelta(minutes=minutes)


def _item(
    *,
    entity_type: str,
    obj,
    guest_name: str,
    phone: str,
    summary: str,
    amount,
    status: str,
    payment_status: str = "",
    created_at=None,
    minutes: int,
    extra_actions: list[str] | None = None,
) -> dict:
    now = timezone.now()
    created_at = created_at or obj.created_at
    deadline = _deadline(created_at, minutes)
    remaining = int((deadline - now).total_seconds())
    return {
        "entity_type": entity_type,
        "id": obj.pk,
        "reference": obj.reference,
        "guest_name": guest_name,
        "phone": phone,
        "summary": summary,
        "amount": amount,
        "status": status,
        "payment_status": payment_status,
        "created_at": created_at.isoformat(),
        "deadline_at": deadline.isoformat(),
        "seconds_remaining": remaining,
        "overdue": remaining <= 0,
        "actions": ["confirm", "decline", *(extra_actions or [])],
    }


def frontdesk_queue() -> list[dict]:
    settings_obj = HotelSetting.load()
    target = settings_obj.frontdesk_target_minutes
    items: list[dict] = []

    bookings = Booking.objects.filter(
        status__in=(BookingStatus.PENDING_PAYMENT, BookingStatus.PENDING_CONFIRMATION)
    ).select_related("room_type")
    for booking in bookings:
        event = _latest_pending_event(booking)
        payment = booking.payments.order_by("-created_at").first()
        items.append(
            _item(
                entity_type="booking",
                obj=booking,
                guest_name=booking.guest_name,
                phone=booking.phone,
                summary=(
                    f"{booking.room_type.name_en}  {booking.checkin:%d %b} -> "
                    f"{booking.checkout:%d %b}  {booking.guests} guests  "
                    f"{booking.nights} nights"
                ),
                amount=as_kes_int(booking.total),
                status=booking.status,
                payment_status=payment.status if payment else "unpaid",
                created_at=event.created_at if event else booking.updated_at,
                minutes=target,
            )
        )

    for table in TableBooking.objects.filter(status=TableBooking.Status.PENDING):
        items.append(
            _item(
                entity_type="table_booking",
                obj=table,
                guest_name=table.guest_name,
                phone=table.phone,
                summary=(
                    f"Restaurant  {table.date:%d %b}  {table.time:%H:%M}  "
                    f"{table.party_size} guests"
                ),
                amount=None,
                status=table.status,
                minutes=target,
            )
        )

    for enquiry in ConferenceEnquiry.objects.filter(
        status=ConferenceEnquiry.Status.PENDING
    ):
        items.append(
            _item(
                entity_type="conference_enquiry",
                obj=enquiry,
                guest_name=enquiry.guest_name,
                phone=enquiry.phone,
                summary=(
                    f"Conference  {enquiry.date:%d %b}  "
                    f"{enquiry.get_session_display()}  {enquiry.people} people  "
                    f"{enquiry.get_layout_display()}"
                ),
                amount=None,
                status=enquiry.status,
                minutes=target,
            )
        )

    for gym_pass in GymDayPass.objects.filter(
        status=GymDayPass.Status.PENDING_CONFIRMATION
    ):
        items.append(
            _item(
                entity_type="gym_pass",
                obj=gym_pass,
                guest_name=gym_pass.full_name,
                phone=gym_pass.phone,
                summary=(
                    f"Gym day pass  {gym_pass.date:%d %b}  "
                    f"{gym_pass.get_payment_method_display()}"
                ),
                amount=as_kes_int(gym_pass.amount),
                status=gym_pass.status,
                payment_status=(
                    "paid"
                    if gym_pass.payment_method == GymDayPass.PaymentMethod.RECEPTION
                    else "pending"
                ),
                minutes=target,
            )
        )

    items.sort(key=lambda item: item["created_at"])
    return items


def bank_transfer_queue() -> list[dict]:
    settings_obj = HotelSetting.load()
    now = timezone.now()
    items = []
    payments = (
        Payment.objects.filter(
            provider=Payment.Provider.BANK_TRANSFER,
            status=Payment.Status.PENDING,
            booking__status=BookingStatus.PENDING_PAYMENT,
        )
        .select_related("booking", "booking__room_type")
        .prefetch_related("bank_proofs")
        .order_by("booking__hold_expires_at", "created_at")
    )
    for payment in payments:
        booking = payment.booking
        hold = booking.hold_expires_at
        seconds_left = int((hold - now).total_seconds()) if hold else None
        proofs = list(payment.bank_proofs.all())
        latest_proof = proofs[0] if proofs else None
        items.append(
            {
                "payment_public_id": str(payment.public_id),
                "payment_reference": payment.reference,
                "booking_id": booking.pk,
                "booking_reference": booking.reference,
                "guest_name": booking.guest_name,
                "phone": booking.phone,
                "amount": as_kes_int(payment.amount),
                "currency": payment.currency,
                "provider_reference": payment.provider_reference,
                "status": payment.status,
                "requires_review": payment.requires_review,
                "review_reason": payment.review_reason,
                "hold_expires_at": hold.isoformat() if hold else None,
                "seconds_left": seconds_left,
                "overdue": bool(seconds_left is not None and seconds_left <= 0),
                "proof_count": len(proofs),
                "latest_proof_at": (
                    latest_proof.created_at.isoformat() if latest_proof else None
                ),
                "proofs": [
                    {
                        "id": proof.pk,
                        "created_at": proof.created_at.isoformat(),
                        "note": proof.note,
                        "original_name": proof.original_name,
                        "size_bytes": proof.size_bytes,
                    }
                    for proof in proofs[:5]
                ],
                "target_minutes": settings_obj.frontdesk_target_minutes,
            }
        )
    return items


def new_booking_alerts() -> list[dict]:
    """Bookings placed inside the alert window, with acknowledgement state.

    The list is intentionally small (ten minutes of bookings) and is polled by
    the staff dashboard, so every card can show an independent countdown.
    """

    now = timezone.now()
    cutoff = now - timedelta(minutes=NEW_BOOKING_ALERT_MINUTES)
    bookings = (
        Booking.objects.filter(created_at__gte=cutoff)
        .select_related("room_type", "desk_alert_ack", "desk_alert_ack__acknowledged_by")
        .order_by("-created_at")
    )
    rows: list[dict] = []
    for booking in bookings:
        deadline = booking.created_at + timedelta(minutes=NEW_BOOKING_ALERT_MINUTES)
        ack = getattr(booking, "desk_alert_ack", None)
        actor = ack.acknowledged_by if ack else None
        rows.append(
            {
                "booking_id": booking.pk,
                "reference": booking.reference,
                "guest_name": booking.guest_name,
                "phone": booking.phone,
                "room_type": booking.room_type.name_en,
                "checkin": booking.checkin.isoformat(),
                "checkout": booking.checkout.isoformat(),
                "guests": booking.guests,
                "nights": booking.nights,
                "amount": as_kes_int(booking.total),
                "status": booking.status,
                "created_at": booking.created_at.isoformat(),
                "deadline_at": deadline.isoformat(),
                "seconds_remaining": max(0, int((deadline - now).total_seconds())),
                "acknowledged_at": ack.acknowledged_at.isoformat() if ack else None,
                "acknowledged_by": (
                    actor.get_full_name() or actor.get_username()
                    if actor
                    else ""
                ),
            }
        )
    return rows


def acknowledge_booking_alert(*, booking_id: int, actor) -> BookingAlertAck:
    booking = Booking.objects.filter(pk=booking_id).first()
    if booking is None:
        raise ActionError("That booking no longer exists.")
    ack, _created = BookingAlertAck.objects.get_or_create(
        booking=booking, defaults={"acknowledged_by": actor}
    )
    if ack.acknowledged_by_id is None and actor is not None:
        ack.acknowledged_by = actor
        ack.save(update_fields=("acknowledged_by",))
    record_audit(
        "frontdesk.alert.acknowledged",
        actor=actor,
        entity_type="booking",
        entity_id=booking_id,
        metadata={"reference": booking.reference},
    )
    return ack


def _parse_amount(value) -> Decimal:
    try:
        amount = Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError) as exc:
        raise ActionError("Enter a valid amount.") from exc
    if amount != amount.quantize(Decimal("1")):
        raise ActionError("Amount must be a whole KES amount.")
    if amount <= 0:
        raise ActionError("Amount must be greater than zero.")
    return amount


def _can_manage_finance(actor) -> bool:
    return bool(
        actor
        and getattr(actor, "is_authenticated", False)
        and (getattr(actor, "is_superuser", False) or actor.has_role("director", "finance"))
    )


def _booking_confirm(booking: Booking, actor, *, bank_reference: str = "", amount=None) -> tuple[str, str]:
    previous = booking.status
    if booking.status == BookingStatus.PENDING_PAYMENT:
        payment = (
            booking.payments.filter(provider=Payment.Provider.BANK_TRANSFER, status=Payment.Status.PENDING)
            .order_by("-created_at")
            .first()
        )
        if payment:
            bank_reference = str(bank_reference or "").strip()
            if not bank_reference:
                raise ActionError("Enter the bank reference or transaction ID.")
            if amount in (None, ""):
                raise ActionError("Enter the amount received.")
            received_amount = _parse_amount(amount)

            if (
                payment.status == Payment.Status.SUCCEEDED
                and (payment.provider_reference or "").strip() == bank_reference
            ):
                # Idempotent confirmation: same reference already confirmed.
                pass
            else:
                duplicate = (
                    Payment.objects.filter(
                        provider=Payment.Provider.BANK_TRANSFER,
                        provider_reference__iexact=bank_reference,
                    )
                    .exclude(pk=payment.pk)
                    .exists()
                )
                if duplicate:
                    raise ActionError("That bank reference was already used for another payment.")

                if received_amount != payment.amount:
                    # Pre-check in apply_action records the review flag/audit.
                    raise ActionError(
                        "Amount does not match this booking. The payment was sent to the review queue."
                    )

                transition(
                    payment,
                    Payment.Status.SUCCEEDED,
                    actor=actor,
                    reason="Confirmed at front desk",
                    metadata={
                        "channel": "front_desk_manual_confirmation",
                        "bank_reference": bank_reference,
                        "amount": str(received_amount),
                    },
                    set_fields={
                        "paid_at": timezone.now(),
                        "provider_reference": bank_reference,
                        "failure_message": "Confirmed at front desk",
                        "requires_review": False,
                        "review_reason": "",
                    },
                )
                record_payment_event(
                    event_type=PaymentEvent.EventType.MANUAL_CONFIRMATION,
                    payment=payment,
                    to_status=Payment.Status.SUCCEEDED,
                    actor=actor,
                    reason="Front desk marked the bank transfer as received",
                    metadata={
                        "booking": booking.reference,
                        "bank_reference": bank_reference,
                        "amount": str(received_amount),
                    },
                )
                record_audit(
                    "payments.bank_transfer.confirmed",
                    actor=actor,
                    entity_type="payment",
                    entity_id=str(payment.public_id),
                    metadata={"booking": booking.reference, "bank_reference": bank_reference},
                )
        # The state machine treats "payment received" and "confirmed by the
        # front desk" as separate steps, so walk through both explicitly.
        transition_booking(
            booking,
            BookingStatus.PENDING_CONFIRMATION,
            actor=actor,
            reason="Payment confirmed at front desk",
        )
    transition_booking(booking, BookingStatus.CONFIRMED, actor=actor, reason="Confirmed at front desk")
    return previous, booking.status


def _booking_decline(booking: Booking, actor) -> tuple[str, str]:
    previous = booking.status
    transition_booking(booking, BookingStatus.DECLINED, actor=actor, reason="Declined at front desk")
    return previous, booking.status


def _handle_bank_amount_mismatch(*, booking: Booking, actor, bank_reference: str, amount) -> None:
    payment = (
        Payment.objects.filter(
            booking=booking,
            provider=Payment.Provider.BANK_TRANSFER,
            status=Payment.Status.PENDING,
        )
        .order_by("-created_at")
        .first()
    )
    if not payment:
        return
    bank_reference = str(bank_reference or "").strip()
    if not bank_reference or amount in (None, ""):
        return
    received_amount = _parse_amount(amount)
    if received_amount == payment.amount:
        return
    mismatch_reason = (
        f"Amount mismatch: expected KES {int(payment.amount)}, received KES {int(received_amount)}."
    )
    Payment.objects.filter(pk=payment.pk).update(
        requires_review=True,
        review_reason=mismatch_reason,
        updated_at=timezone.now(),
    )
    record_payment_event(
        event_type=PaymentEvent.EventType.SECURITY_EVENT,
        payment=payment,
        from_status=payment.status,
        to_status=payment.status,
        actor=actor,
        reason="Bank transfer amount mismatch moved to review",
        metadata={
            "booking": booking.reference,
            "bank_reference": bank_reference,
            "expected_amount": str(payment.amount),
            "received_amount": str(received_amount),
        },
    )
    record_audit(
        "payments.bank_transfer.amount_mismatch",
        actor=actor,
        entity_type="payment",
        entity_id=str(payment.public_id),
        metadata={
            "booking": booking.reference,
            "bank_reference": bank_reference,
            "expected_amount": str(payment.amount),
            "received_amount": str(received_amount),
        },
    )
    raise ActionError(
        "Amount does not match this booking. The payment was sent to the review queue."
    )


def apply_action(
    *,
    entity_type: str,
    entity_id: int,
    action: str,
    actor,
    request_id: str = "",
    bank_reference: str = "",
    amount=None,
    request=None,
) -> DeskAction:
    # Amount mismatch must be recorded for staff review even though confirmation fails.
    if entity_type == "booking" and action == "confirm":
        booking = Booking.objects.filter(pk=entity_id).first()
        if booking and booking.status == BookingStatus.PENDING_PAYMENT:
            # Run outside the action transaction so the review flag persists on mismatch.
            _handle_bank_amount_mismatch(booking=booking, actor=actor, bank_reference=bank_reference, amount=amount)
    return _apply_action_atomic(
        entity_type=entity_type,
        entity_id=entity_id,
        action=action,
        actor=actor,
        request_id=request_id,
        bank_reference=bank_reference,
        amount=amount,
        request=request,
    )


@transaction.atomic
def _apply_action_atomic(
    *,
    entity_type: str,
    entity_id: int,
    action: str,
    actor,
    request_id: str = "",
    bank_reference: str = "",
    amount=None,
    request=None,
) -> DeskAction:
    entity_type = entity_type.strip()
    action = action.strip()
    model_map = {
        "booking": Booking,
        "table_booking": TableBooking,
        "conference_enquiry": ConferenceEnquiry,
        "gym_pass": GymDayPass,
    }
    if entity_type not in model_map:
        raise ActionError("Unknown front desk item type.")
    if action not in ("confirm", "decline", "undo"):
        raise ActionError("Unknown action.")

    obj = model_map[entity_type].objects.select_for_update().filter(pk=entity_id).first()
    if obj is None:
        raise ActionError("That item no longer exists.")

    if action == "undo":
        settings_obj = HotelSetting.load()
        window = timedelta(seconds=settings_obj.frontdesk_undo_seconds)
        latest = (
            DeskAction.objects.filter(
                entity_type=entity_type,
                entity_id=entity_id,
                undone_at__isnull=True,
                action__in=(DeskAction.Action.CONFIRM, DeskAction.Action.DECLINE),
                created_at__gte=timezone.now() - window,
            )
            .order_by("-created_at")
            .first()
        )
        if latest is None:
            raise ActionError("The undo window has closed.")
        previous = latest.previous_status
        current = obj.status
        if entity_type == "booking":
            payment = (
                obj.payments.filter(
                    provider=Payment.Provider.BANK_TRANSFER,
                    status=Payment.Status.SUCCEEDED,
                    failure_message="Confirmed at front desk",
                )
                .order_by("-updated_at")
                .first()
            )
            if payment is not None and not _can_manage_finance(actor):
                raise ActionError("Only finance or a director can undo a bank transfer confirmation.")
            restore_booking_status(
                obj,
                previous,
                actor=actor,
                request=request,
                request_id=request_id,
            )
            if previous == BookingStatus.PENDING_PAYMENT and payment is not None:
                transition(
                    payment,
                    Payment.Status.PENDING,
                    actor=actor,
                    reason="Front desk undid a bank-transfer confirmation",
                    force=True,  # audited staff correction, not a provider event
                    metadata={"undo_of": latest.pk},
                    set_fields={
                        "paid_at": None,
                        "failure_message": "",
                    },
                )
                record_payment_event(
                    event_type=PaymentEvent.EventType.MANUAL_CONFIRMATION,
                    payment=payment,
                    from_status=Payment.Status.SUCCEEDED,
                    to_status=Payment.Status.PENDING,
                    actor=actor,
                    reason="Bank transfer confirmation undone",
                    metadata={"booking": obj.reference, "undo_of": latest.pk},
                )
                record_audit(
                    "payments.bank_transfer.undo",
                    actor=actor,
                    entity_type="payment",
                    entity_id=str(payment.public_id),
                    metadata={"booking": obj.reference},
                )
        else:
            obj.status = previous
            if entity_type == "gym_pass" and current == GymDayPass.Status.CONFIRMED:
                obj.qr_token = None
                if obj.payment_method == GymDayPass.PaymentMethod.RECEPTION:
                    obj.paid_at = None
            obj.save()
        latest.undone_at = timezone.now()
        latest.save(update_fields=("undone_at",))
        desk_action = DeskAction.objects.create(
            entity_type=entity_type,
            entity_id=entity_id,
            action=DeskAction.Action.UNDO,
            previous_status=current,
            new_status=previous,
            actor=actor,
            undo_deadline=None,
        )
        record_audit(
            f"frontdesk.undo.{entity_type}",
            actor=actor,
            entity_type=entity_type,
            entity_id=entity_id,
            metadata={"from": current, "to": previous},
        )
        return desk_action

    previous = obj.status
    if entity_type == "booking":
        if obj.status not in (
            BookingStatus.PENDING_PAYMENT,
            BookingStatus.PENDING_CONFIRMATION,
        ):
            raise ActionError("This booking is no longer waiting for a decision.")
        if action == "confirm":
            previous, new = _booking_confirm(obj, actor, bank_reference=bank_reference, amount=amount)
        else:
            previous, new = _booking_decline(obj, actor)
    elif entity_type == "table_booking":
        if obj.status != TableBooking.Status.PENDING:
            raise ActionError("This table booking has already been handled.")
        new = (
            TableBooking.Status.CONFIRMED
            if action == "confirm"
            else TableBooking.Status.DECLINED
        )
        obj.status = new
        obj.save(update_fields=("status", "updated_at"))
        from apps.notifications.services import notify_table_booking

        notify_table_booking(obj)
    elif entity_type == "conference_enquiry":
        if obj.status != ConferenceEnquiry.Status.PENDING:
            raise ActionError("This conference enquiry has already been handled.")
        new = (
            ConferenceEnquiry.Status.CONFIRMED
            if action == "confirm"
            else ConferenceEnquiry.Status.DECLINED
        )
        obj.status = new
        obj.save(update_fields=("status", "updated_at"))
        from apps.notifications.services import notify_conference_enquiry

        notify_conference_enquiry(obj)
    else:
        if obj.status != GymDayPass.Status.PENDING_CONFIRMATION:
            raise ActionError("This gym day pass is no longer waiting for confirmation.")
        if action == "confirm":
            from apps.facilities.services import confirm_gym_day_pass

            confirm_gym_day_pass(obj)
            from apps.notifications.services import notify_gym_pass

            notify_gym_pass(obj)
            new = obj.status
        else:
            new = GymDayPass.Status.CANCELLED
            obj.status = new
            obj.save(update_fields=("status", "updated_at"))

    settings_obj = HotelSetting.load()
    desk_action = DeskAction.objects.create(
        entity_type=entity_type,
        entity_id=entity_id,
        action=DeskAction.Action.CONFIRM
        if action == "confirm"
        else DeskAction.Action.DECLINE,
        previous_status=previous,
        new_status=new,
        actor=actor,
        undo_deadline=timezone.now()
        + timedelta(seconds=settings_obj.frontdesk_undo_seconds),
    )
    record_audit(
        f"frontdesk.{action}.{entity_type}",
        actor=actor,
        entity_type=entity_type,
        entity_id=entity_id,
        metadata={"from": previous, "to": new},
    )
    return desk_action


def recent_activity(limit: int = 30) -> list[dict]:
    rows = DeskAction.objects.select_related("actor").order_by("-created_at")[:limit]
    return [
        {
            "id": row.pk,
            "entity_type": row.entity_type,
            "entity_id": row.entity_id,
            "action": row.action,
            "previous_status": row.previous_status,
            "new_status": row.new_status,
            "actor": row.actor.get_full_name() if row.actor else "System",
            "created_at": row.created_at.isoformat(),
            "undone_at": row.undone_at.isoformat() if row.undone_at else None,
        }
        for row in rows
    ]


def room_allocation_alerts(limit: int = 20) -> list[dict]:
    since = timezone.now() - timedelta(hours=24)
    return [
        {
            "id": row.pk,
            "room_type": row.metadata.get("room_type", ""),
            "checkin": row.metadata.get("checkin", ""),
            "checkout": row.metadata.get("checkout", ""),
            "created_at": row.created_at.isoformat(),
        }
        for row in AuditLog.objects.filter(
            action="room.no_free_allocation", created_at__gte=since
        ).order_by("-created_at")[:limit]
    ]


def escalate_overdue_items() -> int:
    settings_obj = HotelSetting.load()
    now = timezone.now()
    threshold = now - timedelta(minutes=settings_obj.frontdesk_escalate_minutes)
    count = 0

    for booking in Booking.objects.filter(
        status__in=(BookingStatus.PENDING_PAYMENT, BookingStatus.PENDING_CONFIRMATION),
        escalated_at__isnull=True,
    ):
        event = _latest_pending_event(booking)
        pending_since = event.created_at if event else booking.updated_at
        if pending_since <= threshold:
            from apps.notifications.services import notify_escalation

            notify_escalation(
                booking,
                label="Room booking",
                detail=f"{booking.room_type.name_en}  {booking.checkin} -> {booking.checkout}",
            )
            booking.escalated_at = now
            booking.save(update_fields=("escalated_at", "updated_at"))
            count += 1

    for table in TableBooking.objects.filter(
        status=TableBooking.Status.PENDING,
        escalated_at__isnull=True,
        created_at__lte=threshold,
    ):
        from apps.notifications.services import notify_escalation

        notify_escalation(
            table,
            label="Table booking",
            detail=f"{table.date} {table.time:%H:%M}  {table.party_size} guests",
        )
        table.escalated_at = now
        table.save(update_fields=("escalated_at", "updated_at"))
        count += 1

    for enquiry in ConferenceEnquiry.objects.filter(
        status=ConferenceEnquiry.Status.PENDING,
        escalated_at__isnull=True,
        created_at__lte=threshold,
    ):
        from apps.notifications.services import notify_escalation

        notify_escalation(
            enquiry,
            label="Conference enquiry",
            detail=f"{enquiry.date}  {enquiry.get_session_display()}",
        )
        enquiry.escalated_at = now
        enquiry.save(update_fields=("escalated_at", "updated_at"))
        count += 1

    for gym_pass in GymDayPass.objects.filter(
        status=GymDayPass.Status.PENDING_CONFIRMATION,
        escalated_at__isnull=True,
        created_at__lte=threshold,
    ):
        from apps.notifications.services import notify_escalation

        notify_escalation(
            gym_pass,
            label="Gym day pass",
            detail=f"{gym_pass.date}  {gym_pass.full_name}",
        )
        gym_pass.escalated_at = now
        gym_pass.save(update_fields=("escalated_at", "updated_at"))
        count += 1

    return count
