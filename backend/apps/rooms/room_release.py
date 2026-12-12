from __future__ import annotations

from datetime import date, datetime, time, timedelta

from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.db import transaction
from django.utils import timezone

from apps.bookings.models import Booking, BookingStatus
from apps.common.audit import record_audit
from apps.common.errors import PublicError
from apps.common.utils import hotel_now, hotel_tz

from .models import Room

RELEASE_BOOKING_STATUSES = (
    BookingStatus.PENDING_CONFIRMATION,
    BookingStatus.CONFIRMED,
)


class RoomActionError(PublicError):
    """A room check-out or hold error with a curated, staff-facing message."""


def scheduled_room_release_at(departure: date) -> datetime:
    try:
        release_time = time.fromisoformat(settings.ROOM_RELEASE_TIME)
    except ValueError as exc:
        raise ImproperlyConfigured("ROOM_RELEASE_TIME must be HH:MM.") from exc
    if release_time.tzinfo is not None:
        raise ImproperlyConfigured("ROOM_RELEASE_TIME must be a local hotel time.")
    if settings.ROOM_RELEASE_DAY_OFFSET < 0:
        raise ImproperlyConfigured("ROOM_RELEASE_DAY_OFFSET cannot be negative.")
    release_date = departure + timedelta(days=settings.ROOM_RELEASE_DAY_OFFSET)
    return timezone.make_aware(datetime.combine(release_date, release_time), hotel_tz())


def room_release_at(booking: Booking) -> datetime:
    return booking.room_release_override_at or scheduled_room_release_at(booking.checkout)


def current_room_booking(room: Room, *, now=None) -> Booking | None:
    now = now or hotel_now()
    today = now.astimezone(hotel_tz()).date()
    candidates = Booking.objects.filter(
        room_id=room.pk,
        status__in=RELEASE_BOOKING_STATUSES,
        checkin__lte=today,
        room_released_at__isnull=True,
    ).order_by("-checkin", "-created_at")
    for booking in candidates:
        if (
            booking.checkout >= today
            or room_release_at(booking).astimezone(hotel_tz()).date() >= today
            or booking.room_release_alerted_at
            or room.status == Room.Status.OCCUPIED
        ):
            return booking
    return None


def occupied_room_blocks_checkin(room: Room, checkin: date, *, now=None) -> bool:
    if room.status != Room.Status.OCCUPIED:
        return False
    now = now or hotel_now()
    today = now.astimezone(hotel_tz()).date()
    booking = current_room_booking(room, now=now)
    if booking is None:
        return True
    if booking.checked_out_at is None and not settings.AUTO_RELEASE_WITHOUT_CHECKOUT:
        return True
    release_date = room_release_at(booking).astimezone(hotel_tz()).date()
    return checkin <= release_date


def _lock_room_and_current_booking(room_id: int) -> tuple[Room, Booking | None]:
    room_snapshot = Room.objects.get(pk=room_id)
    booking = current_room_booking(room_snapshot)
    if booking is not None:
        booking = Booking.objects.select_for_update().get(pk=booking.pk)
    room = Room.objects.select_for_update().get(pk=room_id)
    if (
        booking is not None
        and (booking.room_id != room.pk or booking.room_released_at is not None)
    ):
        booking = None
    return room, booking


def _newer_current_booking(booking: Booking, *, today: date) -> bool:
    return Booking.objects.filter(
        room_id=booking.room_id,
        status__in=RELEASE_BOOKING_STATUSES,
        checkin__lte=today,
        checkout__gt=today,
        room_released_at__isnull=True,
    ).exclude(pk=booking.pk).exists()


@transaction.atomic
def mark_room_checked_out(room_id: int, *, actor=None, request=None) -> Booking:
    room, booking = _lock_room_and_current_booking(room_id)
    if booking is None:
        raise RoomActionError("No current booking is assigned to this room.")
    if booking.checked_out_at is None:
        booking.checked_out_at = timezone.now()
        booking.room_release_alerted_at = None
        booking.save(
            update_fields=("checked_out_at", "room_release_alerted_at", "updated_at")
        )
        record_audit(
            "room.guest_checked_out",
            actor=actor,
            entity_type="booking",
            entity_id=booking.pk,
            metadata={"reference": booking.reference, "room_number": room.number},
            request=request,
        )
    return booking


@transaction.atomic
def place_room_hold(
    room_id: int,
    *,
    reason: str,
    expected_release_at: datetime,
    actor=None,
    request=None,
) -> Booking:
    room, booking = _lock_room_and_current_booking(room_id)
    if booking is None:
        raise RoomActionError("No current booking is assigned to this room.")
    if not reason.strip():
        raise RoomActionError("A reason is required for a room hold.")
    if timezone.is_naive(expected_release_at):
        raise RoomActionError("Expected release time must include a timezone.")
    if expected_release_at <= timezone.now():
        raise RoomActionError("Expected release time must be in the future.")

    booking.room_hold_reason = reason.strip()
    booking.room_release_override_at = expected_release_at
    booking.room_release_alerted_at = None
    booking.checked_out_at = None
    booking.save(
        update_fields=(
            "room_hold_reason",
            "room_release_override_at",
            "room_release_alerted_at",
            "checked_out_at",
            "updated_at",
        )
    )
    record_audit(
        "room.hold_extended",
        actor=actor,
        entity_type="booking",
        entity_id=booking.pk,
        metadata={
            "reference": booking.reference,
            "room_number": room.number,
            "reason": booking.room_hold_reason,
            "expected_release_at": expected_release_at.isoformat(),
        },
        request=request,
    )
    return booking


@transaction.atomic
def set_room_status(
    room_id: int,
    status: str,
    *,
    actor=None,
    request=None,
) -> Room:
    room_snapshot = Room.objects.get(pk=room_id)
    booking = current_room_booking(room_snapshot) if status == Room.Status.FREE else None
    if booking is not None:
        booking = Booking.objects.select_for_update().get(pk=booking.pk)
    room = Room.objects.select_for_update().get(pk=room_id)
    previous = room.status
    if booking is not None and (
        booking.room_id != room.pk or booking.room_released_at is not None
    ):
        booking = None
    if previous == status and booking is None:
        return room

    now = timezone.now()
    if booking is not None:
        booking.checked_out_at = booking.checked_out_at or now
        booking.room_released_at = now
        booking.room_release_override_at = None
        booking.room_hold_reason = ""
        booking.room_release_alerted_at = None
        booking.save(
            update_fields=(
                "checked_out_at",
                "room_released_at",
                "room_release_override_at",
                "room_hold_reason",
                "room_release_alerted_at",
                "updated_at",
            )
        )

    if previous != status:
        room.status = status
        room.save(update_fields=("status", "updated_at"))
    record_audit(
        "room.manually_released" if status == Room.Status.FREE else "room.marked_occupied",
        actor=actor,
        entity_type="room",
        entity_id=room.pk,
        metadata={
            "room_number": room.number,
            "from": previous,
            "to": status,
            "booking_reference": booking.reference if booking else "",
        },
        request=request,
    )
    return room


def release_booking_for_terminal_status(
    booking: Booking, *, actor=None, request=None
) -> None:
    if not booking.room_id:
        return
    room = Room.objects.select_for_update().get(pk=booking.room_id)
    now = timezone.now()
    booking.room_released_at = now
    booking.checked_out_at = booking.checked_out_at or now
    booking.room_release_override_at = None
    booking.room_hold_reason = ""
    booking.room_release_alerted_at = None
    if (
        room.status == Room.Status.OCCUPIED
        and not _newer_current_booking(booking, today=hotel_now().date())
    ):
        room.status = Room.Status.FREE
        room.save(update_fields=("status", "updated_at"))
    record_audit(
        "room.booking_allocation_released",
        actor=actor,
        entity_type="booking",
        entity_id=booking.pk,
        metadata={
            "reference": booking.reference,
            "room_number": room.number,
            "booking_status": booking.status,
        },
        request=request,
    )


def _mark_released(booking: Booking, room: Room, now, *, release_room: bool) -> None:
    booking.room_released_at = now
    booking.room_release_alerted_at = None
    booking.room_release_override_at = None
    booking.room_hold_reason = ""
    booking.save(
        update_fields=(
            "room_released_at",
            "room_release_alerted_at",
            "room_release_override_at",
            "room_hold_reason",
            "updated_at",
        )
    )
    if release_room and room.status != Room.Status.FREE:
        room.status = Room.Status.FREE
        room.save(update_fields=("status", "updated_at"))
    record_audit(
        "room.automatically_released",
        entity_type="booking",
        entity_id=booking.pk,
        metadata={
            "reference": booking.reference,
            "room_number": room.number,
            "room_status": room.status,
        },
    )


def release_due_rooms(*, now=None) -> dict[str, int]:
    now = now or timezone.now()
    hotel_current_time = now.astimezone(hotel_tz())
    due_ids = Booking.objects.filter(
        status__in=RELEASE_BOOKING_STATUSES,
        room__isnull=False,
        room_released_at__isnull=True,
        checkin__lte=hotel_current_time.date(),
    ).values_list("pk", flat=True)
    released = 0
    alerted = 0

    for booking_id in due_ids.iterator():
        with transaction.atomic():
            booking = (
                Booking.objects.select_for_update()
                .filter(pk=booking_id, room_released_at__isnull=True)
                .first()
            )
            if booking is None:
                continue
            room = Room.objects.select_for_update().get(pk=booking.room_id)
            release_at = room_release_at(booking)
            if release_at > now:
                continue

            if _newer_current_booking(booking, today=hotel_current_time.date()):
                _mark_released(booking, room, now, release_room=False)
                released += 1
                continue

            if (
                booking.checked_out_at is None
                and not settings.AUTO_RELEASE_WITHOUT_CHECKOUT
            ):
                if booking.room_release_alerted_at is None:
                    booking.room_release_alerted_at = now
                    booking.save(
                        update_fields=("room_release_alerted_at", "updated_at")
                    )
                    record_audit(
                        "room.release_requires_checkout",
                        entity_type="booking",
                        entity_id=booking.pk,
                        metadata={
                            "reference": booking.reference,
                            "room_number": room.number,
                            "expected_release_at": release_at.isoformat(),
                        },
                    )
                    alerted += 1
                continue

            _mark_released(
                booking,
                room,
                now,
                release_room=room.status == Room.Status.OCCUPIED,
            )
            released += 1

    return {"released": released, "alerted": alerted}
