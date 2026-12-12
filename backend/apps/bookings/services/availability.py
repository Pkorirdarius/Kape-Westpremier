from __future__ import annotations

from datetime import date, datetime, time, timedelta

from django.conf import settings
from django.db.models import Q
from django.utils import timezone

from apps.bookings.models import Booking, BookingStatus, INVENTORY_STATUSES
from apps.common.utils import hotel_now, hotel_tz
from apps.rooms.models import Room, RoomBlock, RoomType
from apps.rooms.room_release import room_release_at


def iter_nights(checkin: date, checkout: date):
    cursor = checkin
    while cursor < checkout:
        yield cursor
        cursor += timedelta(days=1)


def _active_inventory_bookings(room_type: RoomType, checkin: date, checkout: date):
    """Bookings that reserve a room on at least one night in the range.

    Held and pending-payment bookings only reserve while their hold has not
    expired. Paid/confirmed bookings never expire.
    """

    now = timezone.now()
    date_overlap = Q(checkin__lt=checkout, checkout__gt=checkin)
    hold_overlap = Q()
    if settings.ROOM_HOLD_BLOCKS_ONLINE_AVAILABILITY:
        offset = settings.ROOM_RELEASE_DAY_OFFSET
        hold_statuses = (
            BookingStatus.PENDING_CONFIRMATION,
            BookingStatus.CONFIRMED,
        )
        hold_overlap |= Q(
            status__in=hold_statuses,
            room__isnull=False,
            room_released_at__isnull=True,
            checkout__lt=checkout,
            checkout__gte=checkin - timedelta(days=offset),
        )
        range_start = timezone.make_aware(
            datetime.combine(checkin, time.min), hotel_tz()
        )
        hold_overlap |= Q(
            status__in=hold_statuses,
            room__isnull=False,
            room_released_at__isnull=True,
            checkout__lt=checkout,
            room_release_override_at__gte=range_start,
        )
        if not settings.AUTO_RELEASE_WITHOUT_CHECKOUT:
            hold_overlap |= Q(
                status__in=hold_statuses,
                room__isnull=False,
                room_released_at__isnull=True,
                checkin__lte=hotel_now().date(),
                checked_out_at__isnull=True,
                checkout__lt=checkout,
            )
    return Booking.objects.filter(
        room_type=room_type,
        status__in=INVENTORY_STATUSES,
    ).filter(date_overlap | hold_overlap).filter(
        Q(status__in=(BookingStatus.PENDING_CONFIRMATION, BookingStatus.CONFIRMED))
        | Q(hold_expires_at__gt=now)
    )


def available_rooms(
    room_type: RoomType,
    checkin: date,
    checkout: date,
    *,
    exclude_booking_id: int | None = None,
) -> int:
    """Minimum available website rooms across every night of the stay."""

    if checkout <= checkin:
        return 0

    physical_rooms = list(
        Room.objects.filter(room_type=room_type).values_list("id", flat=True)
    )
    inventory = min(room_type.online_inventory, len(physical_rooms))
    if inventory <= 0:
        return 0

    # Front-desk occupancy reserves the numbered room even without a booking.
    manually_occupied = {
        f"room-{room_id}"
        for room_id in Room.objects.filter(
            room_type=room_type, status=Room.Status.OCCUPIED
        ).values_list("id", flat=True)
    }
    today = hotel_now().date()

    bookings = list(
        _active_inventory_bookings(room_type, checkin, checkout).only(
            "checkin",
            "checkout",
            "room_id",
            "status",
            "checked_out_at",
            "room_released_at",
            "room_release_override_at",
        )
    )
    if exclude_booking_id:
        bookings = [b for b in bookings if b.pk != exclude_booking_id]

    blocks = list(
        RoomBlock.objects.filter(
            room_type=room_type, start_date__lt=checkout, end_date__gt=checkin
        ).only("start_date", "end_date", "quantity")
    )

    minimum = inventory
    for night in iter_nights(checkin, checkout):
        # KNOWN LIMITATION: this minimum does not verify that one numbered room
        # remains free for the whole stay. Whole-stay room matching is deferred
        # pending a design decision.
        # A physical room is only counted once even when several records refer
        # to it: assigned bookings use room_id, legacy rows fall back to their id.
        # Manual front-desk occupancy applies only to tonight or nights already
        # past. Future stays can use a room currently occupied today.
        occupied = set(manually_occupied) if night <= today else set()
        for booking in bookings:
            if not booking.room_id:
                if booking.checkin <= night < booking.checkout:
                    occupied.add(f"legacy-{booking.pk}")
                continue

            if booking.room_released_at:
                released_date = booking.room_released_at.astimezone(hotel_tz()).date()
                if booking.checkin <= night < min(booking.checkout, released_date):
                    occupied.add(f"room-{booking.room_id}")
                continue

            if booking.checkin <= night < booking.checkout:
                occupied.add(f"room-{booking.room_id}")
                continue

            if (
                settings.ROOM_HOLD_BLOCKS_ONLINE_AVAILABILITY
                and booking.status
                in (BookingStatus.PENDING_CONFIRMATION, BookingStatus.CONFIRMED)
                and booking.checkout <= night
            ):
                if (
                    not settings.AUTO_RELEASE_WITHOUT_CHECKOUT
                    and booking.checked_out_at is None
                    and booking.checkin <= today
                ):
                    occupied.add(f"room-{booking.room_id}")
                elif (
                    night
                    <= room_release_at(booking).astimezone(hotel_tz()).date()
                ):
                    occupied.add(f"room-{booking.room_id}")
        blocked = sum(
            block.quantity
            for block in blocks
            if block.start_date <= night < block.end_date
        )
        minimum = min(minimum, inventory - len(occupied) - blocked)
    return max(0, minimum)


def availability_for_range(checkin: date, checkout: date, guests: int = 1):
    results = []
    for room_type in RoomType.objects.filter(active=True).prefetch_related(
        "rate_plans"
    ):
        count = available_rooms(room_type, checkin, checkout)
        results.append(
            {
                "room_type": room_type,
                "available_rooms": count,
                "sleeps": room_type.sleeps,
                "fits_guests": guests <= room_type.sleeps,
                "from_price": room_type.from_price,
            }
        )
    return results
