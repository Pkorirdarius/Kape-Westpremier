from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta
from threading import Barrier

import pytest
from django.db import close_old_connections, connection
from django.test import override_settings
from django.utils import timezone

from apps.bookings.models import Booking, BookingStatus
from apps.bookings.state import transition_booking
from apps.common.utils import hotel_tz, hotel_today
from apps.rates.models import MealPlan
from apps.rooms.models import Room
from apps.rooms.room_release import (
    mark_room_checked_out,
    occupied_room_blocks_checkin,
    release_due_rooms,
    scheduled_room_release_at,
    set_room_status,
)


def create_allocated_booking(room_type, room, meal_plan, *, checkin, checkout):
    return Booking.objects.create(
        reference=f"WP{timezone.now():%H%M%S%f}",
        room_type=room_type,
        room=room,
        rate_plan=room_type.rate_plans.first(),
        meal_plan=meal_plan,
        checkin=checkin,
        checkout=checkout,
        first_name="Amina",
        last_name="Wanjiku",
        email="amina@example.com",
        phone="254712345678",
        status=BookingStatus.CONFIRMED,
    )


def test_scheduled_release_uses_hotel_timezone_and_handles_month_end():
    with override_settings(ROOM_RELEASE_TIME="16:00", ROOM_RELEASE_DAY_OFFSET=1):
        release_at = scheduled_room_release_at(date(2026, 1, 31))

    assert release_at == timezone.make_aware(
        datetime(2026, 2, 1, 16, 0), hotel_tz()
    )


def test_due_room_without_checkout_alerts_once_even_if_room_status_is_free(
    room_type, meal_plan
):
    today = hotel_today()
    room = Room.objects.filter(room_type=room_type).first()
    checkout = today
    booking = create_allocated_booking(
        room_type,
        room,
        meal_plan,
        checkin=checkout - timedelta(days=2),
        checkout=checkout,
    )
    release_at = scheduled_room_release_at(checkout)
    run_at = release_at + timedelta(minutes=1)

    result = release_due_rooms(now=run_at)
    booking.refresh_from_db()
    assert result == {"released": 0, "alerted": 1}
    assert booking.room_released_at is None
    assert booking.room_release_alerted_at is not None

    assert release_due_rooms(now=run_at) == {"released": 0, "alerted": 0}

    mark_room_checked_out(room.pk)
    assert release_due_rooms(now=run_at) == {"released": 1, "alerted": 0}
    booking.refresh_from_db()
    assert booking.room_released_at == run_at
    assert booking.room_release_alerted_at is None


def test_auto_release_without_checkout_is_configurable(room_type, meal_plan):
    today = hotel_today()
    room = Room.objects.filter(room_type=room_type).first()
    room.status = Room.Status.OCCUPIED
    room.save(update_fields=("status",))
    booking = create_allocated_booking(
        room_type,
        room,
        meal_plan,
        checkin=today - timedelta(days=2),
        checkout=today,
    )
    run_at = scheduled_room_release_at(today) + timedelta(minutes=1)

    with override_settings(AUTO_RELEASE_WITHOUT_CHECKOUT=True):
        assert release_due_rooms(now=run_at) == {"released": 1, "alerted": 0}

    booking.refresh_from_db()
    room.refresh_from_db()
    assert booking.room_released_at == run_at
    assert room.status == Room.Status.FREE


def test_extended_hold_waits_until_its_expected_release_time(room_type, meal_plan):
    today = hotel_today()
    room = Room.objects.filter(room_type=room_type).first()
    checkout = today - timedelta(days=2)
    booking = create_allocated_booking(
        room_type,
        room,
        meal_plan,
        checkin=checkout - timedelta(days=2),
        checkout=checkout,
    )
    booking.checked_out_at = timezone.now()
    booking.room_release_override_at = timezone.now() + timedelta(days=2)
    booking.room_hold_reason = "Late checkout"
    booking.save(
        update_fields=(
            "checked_out_at",
            "room_release_override_at",
            "room_hold_reason",
            "updated_at",
        )
    )
    release_at = booking.room_release_override_at

    assert release_due_rooms(now=release_at - timedelta(minutes=1)) == {
        "released": 0,
        "alerted": 0,
    }
    assert release_due_rooms(now=release_at + timedelta(minutes=1)) == {
        "released": 1,
        "alerted": 0,
    }
    booking.refresh_from_db()
    assert booking.room_released_at == release_at + timedelta(minutes=1)


def test_online_hold_setting_controls_date_availability(room_type, meal_plan):
    room = Room.objects.filter(room_type=room_type).first()
    checkout = hotel_today() + timedelta(days=3)
    booking = create_allocated_booking(
        room_type,
        room,
        meal_plan,
        checkin=checkout - timedelta(days=2),
        checkout=checkout,
    )
    search_start = checkout + timedelta(days=1)
    search_end = search_start + timedelta(days=1)

    from apps.bookings.services.availability import available_rooms

    with override_settings(ROOM_HOLD_BLOCKS_ONLINE_AVAILABILITY=True):
        assert available_rooms(room_type, search_start, search_end) == 1
    with override_settings(ROOM_HOLD_BLOCKS_ONLINE_AVAILABILITY=False):
        assert available_rooms(room_type, search_start, search_end) == 2

    assert booking.room_id == room.pk


def test_unchecked_past_room_stays_blocked_from_default_online_inventory(
    room_type, meal_plan
):
    room = Room.objects.filter(room_type=room_type).first()
    checkout = hotel_today() - timedelta(days=3)
    create_allocated_booking(
        room_type,
        room,
        meal_plan,
        checkin=checkout - timedelta(days=2),
        checkout=checkout,
    )
    search_start = hotel_today() + timedelta(days=3)

    from apps.bookings.services.availability import available_rooms

    with override_settings(ROOM_HOLD_BLOCKS_ONLINE_AVAILABILITY=True):
        assert available_rooms(
            room_type, search_start, search_start + timedelta(days=1)
        ) == 1
    with override_settings(ROOM_HOLD_BLOCKS_ONLINE_AVAILABILITY=False):
        assert available_rooms(
            room_type, search_start, search_start + timedelta(days=1)
        ) == 2


def test_date_based_sales_allocate_a_different_physical_room(room_type, meal_plan):
    room = Room.objects.filter(room_type=room_type).first()
    checkout = hotel_today() + timedelta(days=3)
    create_allocated_booking(
        room_type,
        room,
        meal_plan,
        checkin=checkout - timedelta(days=2),
        checkout=checkout,
    )
    checkin = checkout + timedelta(days=1)
    checkout_for_new_booking = checkin + timedelta(days=1)

    from apps.bookings.services.bookings import _pick_available_room

    with override_settings(ROOM_HOLD_BLOCKS_ONLINE_AVAILABILITY=False):
        allocated_room = _pick_available_room(
            room_type, checkin, checkout_for_new_booking
        )

    assert allocated_room is not None
    assert allocated_room.pk != room.pk


def test_unchecked_past_booking_is_not_reallocated_after_its_release_deadline(
    room_type, meal_plan
):
    room = Room.objects.filter(room_type=room_type).first()
    checkout = hotel_today() - timedelta(days=3)
    create_allocated_booking(
        room_type,
        room,
        meal_plan,
        checkin=checkout - timedelta(days=2),
        checkout=checkout,
    )
    checkin = hotel_today() + timedelta(days=10)

    from apps.bookings.services.bookings import _pick_available_room

    with override_settings(ROOM_HOLD_BLOCKS_ONLINE_AVAILABILITY=False):
        allocated_room = _pick_available_room(
            room_type, checkin, checkin + timedelta(days=1)
        )

    assert allocated_room is not None
    assert allocated_room.pk != room.pk


def test_occupied_unassigned_room_is_never_chosen_for_a_physical_allocation(
    room_type,
):
    room = Room.objects.filter(room_type=room_type).first()
    room.status = Room.Status.OCCUPIED
    room.save(update_fields=("status",))

    assert occupied_room_blocks_checkin(room, hotel_today() + timedelta(days=10))


def test_staff_can_release_an_allocation_early_when_room_is_already_marked_free(
    room_type, meal_plan
):
    room = Room.objects.filter(room_type=room_type).first()
    booking = create_allocated_booking(
        room_type,
        room,
        meal_plan,
        checkin=hotel_today() - timedelta(days=1),
        checkout=hotel_today() + timedelta(days=1),
    )

    set_room_status(room.pk, Room.Status.FREE)

    booking.refresh_from_db()
    assert booking.room_released_at is not None
    assert booking.checked_out_at is not None


@pytest.mark.skipif(
    connection.vendor != "postgresql",
    reason="Concurrent release locking requires PostgreSQL.",
)
@pytest.mark.django_db(transaction=True)
def test_concurrent_release_runs_free_a_room_once(room_type, meal_plan):
    room = Room.objects.filter(room_type=room_type).first()
    checkout = hotel_today() - timedelta(days=1)
    booking = create_allocated_booking(
        room_type,
        room,
        meal_plan,
        checkin=checkout - timedelta(days=2),
        checkout=checkout,
    )
    booking.checked_out_at = timezone.now()
    booking.save(update_fields=("checked_out_at", "updated_at"))
    run_at = scheduled_room_release_at(checkout) + timedelta(minutes=1)
    barrier = Barrier(2)

    def run_release():
        close_old_connections()
        try:
            barrier.wait(timeout=10)
            return release_due_rooms(now=run_at)
        finally:
            close_old_connections()

    with ThreadPoolExecutor(max_workers=2) as executor:
        results = list(executor.map(lambda _: run_release(), range(2)))

    assert sum(result["released"] for result in results) == 1
    booking.refresh_from_db()
    assert booking.room_released_at == run_at


def test_cancellation_releases_the_room_immediately(room_type, meal_plan):
    room = Room.objects.filter(room_type=room_type).first()
    room.status = Room.Status.OCCUPIED
    room.save(update_fields=("status",))
    booking = create_allocated_booking(
        room_type,
        room,
        meal_plan,
        checkin=hotel_today() + timedelta(days=10),
        checkout=hotel_today() + timedelta(days=12),
    )

    transition_booking(booking, BookingStatus.CANCELLED, reason="Guest cancellation")

    booking.refresh_from_db()
    room.refresh_from_db()
    assert booking.room is None
    assert booking.room_released_at is not None
    assert room.status == Room.Status.FREE


def test_front_desk_can_record_checkout_and_extend_a_room_hold(
    api, room_type, meal_plan
):
    from apps.accounts.models import User, UserRole

    user = User.objects.create_user(
        username="release-desk",
        email="release-desk@example.com",
        password="strong-test-password",
        role=UserRole.FRONT_DESK,
        is_staff=True,
    )
    api.force_login(user)
    room = Room.objects.filter(room_type=room_type).first()
    booking = create_allocated_booking(
        room_type,
        room,
        meal_plan,
        checkin=hotel_today() - timedelta(days=2),
        checkout=hotel_today(),
    )
    room.status = Room.Status.OCCUPIED
    room.save(update_fields=("status",))

    checkout_response = api.post(f"/api/v1/staff/rooms/{room.pk}/check-out/")
    assert checkout_response.status_code == 200
    booking.refresh_from_db()
    assert booking.checked_out_at is not None

    expected_release_at = timezone.now() + timedelta(days=2)
    hold_response = api.post(
        f"/api/v1/staff/rooms/{room.pk}/hold/",
        {
            "reason": "Guest extension",
            "expected_release_at": expected_release_at.isoformat(),
        },
        format="json",
    )
    assert hold_response.status_code == 200
    booking.refresh_from_db()
    assert booking.room_hold_reason == "Guest extension"
    assert booking.room_release_override_at == expected_release_at
