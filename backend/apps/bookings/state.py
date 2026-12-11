"""The single source of truth for booking status transitions."""

from __future__ import annotations

import logging
from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from apps.common.audit import record_audit

from .models import Booking, BookingStatus, BookingStatusEvent

logger = logging.getLogger(__name__)

ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    BookingStatus.HELD: {
        BookingStatus.PENDING_PAYMENT,
        BookingStatus.CANCELLED,
        BookingStatus.EXPIRED,
    },
    BookingStatus.PENDING_PAYMENT: {
        BookingStatus.PENDING_CONFIRMATION,
        BookingStatus.DECLINED,
        BookingStatus.CANCELLED,
        BookingStatus.EXPIRED,
    },
    BookingStatus.PENDING_CONFIRMATION: {
        BookingStatus.CONFIRMED,
        BookingStatus.DECLINED,
        BookingStatus.CANCELLED,
    },
    BookingStatus.CONFIRMED: {BookingStatus.CANCELLED},
    BookingStatus.DECLINED: set(),
    BookingStatus.CANCELLED: set(),
    BookingStatus.EXPIRED: set(),
}

TERMINAL_STATUSES = {
    BookingStatus.DECLINED,
    BookingStatus.CANCELLED,
    BookingStatus.EXPIRED,
}


class IllegalTransition(ValueError):
    pass


def can_transition(current: str, target: str) -> bool:
    return target in ALLOWED_TRANSITIONS.get(current, set())


@transaction.atomic
def transition_booking(
    booking: Booking,
    target: str,
    *,
    actor=None,
    reason: str = "",
    request=None,
    request_id: str = "",
    save: bool = True,
) -> Booking:
    """Move a booking to `target`, enforcing the state machine in one place."""

    Booking.objects.select_for_update().only("pk").get(pk=booking.pk)
    booking.refresh_from_db()

    if target == booking.status:
        return booking
    if not can_transition(booking.status, target):
        raise IllegalTransition(
            f"Cannot move booking {booking.reference} from "
            f"{booking.status} to {target}."
        )

    previous = booking.status
    booking.status = target
    now = timezone.now()
    if target == BookingStatus.CONFIRMED:
        booking.confirmed_at = now
        booking.hold_expires_at = None
    elif target == BookingStatus.DECLINED:
        booking.declined_at = now
        booking.hold_expires_at = None
        from apps.rooms.room_release import release_booking_for_terminal_status

        release_booking_for_terminal_status(booking, actor=actor, request=request)
        booking.room = None
    elif target == BookingStatus.CANCELLED:
        booking.cancelled_at = now
        booking.hold_expires_at = None
        from apps.rooms.room_release import release_booking_for_terminal_status

        release_booking_for_terminal_status(booking, actor=actor, request=request)
        booking.room = None
    elif target == BookingStatus.EXPIRED:
        booking.expired_at = now
        booking.hold_expires_at = None
        from apps.rooms.room_release import release_booking_for_terminal_status

        release_booking_for_terminal_status(booking, actor=actor, request=request)
        booking.room = None
    elif target == BookingStatus.PENDING_CONFIRMATION:
        # A paid booking keeps its inventory but no longer expires while the
        # front desk reviews it.
        booking.hold_expires_at = None

    if save:
        booking.save()

    BookingStatusEvent.objects.create(
        booking=booking,
        from_status=previous,
        to_status=target,
        reason=reason,
        actor=actor if getattr(actor, "is_authenticated", False) else None,
        request_id=request_id or "",
    )
    record_audit(
        f"booking.{target}",
        actor=actor,
        entity_type="booking",
        entity_id=booking.pk,
        metadata={"reference": booking.reference, "from": previous, "to": target},
        request=request,
    )

    def _notify():
        try:
            from apps.notifications.services import (
                notify_booking_cancelled,
                notify_booking_confirmed,
                notify_booking_declined,
                notify_new_paid_booking,
            )

            if target == BookingStatus.CONFIRMED:
                notify_booking_confirmed(booking)
            elif target == BookingStatus.CANCELLED:
                notify_booking_cancelled(booking)
            elif target == BookingStatus.DECLINED:
                notify_booking_declined(booking)
            elif target == BookingStatus.PENDING_CONFIRMATION:
                notify_new_paid_booking(booking)
        except Exception:
            logger.exception("Booking notification failed for %s", booking.reference)

    transaction.on_commit(_notify)

    # TODO: notify guests when a booking is DECLINED.
    # TODO: alert front desk staff and escalate when PENDING_CONFIRMATION is overdue.

    return booking


@transaction.atomic
def restore_booking_status(
    booking: Booking,
    previous: str,
    *,
    actor=None,
    reason: str = "Front desk undo",
    request=None,
    request_id: str = "",
) -> Booking:
    """Undo a very recent staff action.

    This intentionally bypasses the forward state machine. Callers must enforce
    the short undo window (the front desk API does).
    """

    from apps.common.models import HotelSetting
    from apps.rooms.models import RoomType
    from .services.availability import available_rooms

    RoomType.objects.select_for_update().get(pk=booking.room_type_id)
    booking.refresh_from_db()
    current = booking.status

    live = (
        BookingStatus.HELD,
        BookingStatus.PENDING_PAYMENT,
        BookingStatus.PENDING_CONFIRMATION,
        BookingStatus.CONFIRMED,
    )
    if previous in live and booking.room_id is None:
        if available_rooms(booking.room_type, booking.checkin, booking.checkout) < 1:
            raise IllegalTransition("Cannot undo: the room is no longer available.")
        from .services.bookings import _pick_available_room
        room = _pick_available_room(
            booking.room_type,
            booking.checkin,
            booking.checkout,
            exclude_booking_id=booking.pk,
        )
        if room is None:
            raise IllegalTransition("Cannot undo: no room can be assigned.")
        booking.room = room

    booking.status = previous
    booking.cancelled_at = booking.declined_at = booking.expired_at = None
    booking.checked_out_at = None
    booking.room_released_at = None
    booking.room_release_override_at = None
    booking.room_hold_reason = ""
    booking.room_release_alerted_at = None
    if previous != BookingStatus.CONFIRMED:
        booking.confirmed_at = None
    if previous in (BookingStatus.HELD, BookingStatus.PENDING_PAYMENT):
        ttl = HotelSetting.load().hold_ttl_minutes
        booking.hold_expires_at = timezone.now() + timedelta(minutes=ttl)
    else:
        booking.hold_expires_at = None
    booking.save(
        update_fields=(
            "status",
            "room",
            "confirmed_at",
            "cancelled_at",
            "declined_at",
            "expired_at",
            "hold_expires_at",
            "checked_out_at",
            "room_released_at",
            "room_release_override_at",
            "room_hold_reason",
            "room_release_alerted_at",
            "updated_at",
        )
    )
    BookingStatusEvent.objects.create(
        booking=booking,
        from_status=current,
        to_status=previous,
        reason=reason,
        actor=actor if getattr(actor, "is_authenticated", False) else None,
        request_id=request_id,
    )
    record_audit(
        "booking.restored",
        actor=actor,
        entity_type="booking",
        entity_id=booking.pk,
        request=request,
        metadata={"reference": booking.reference, "from": current, "to": previous},
    )
    return booking
