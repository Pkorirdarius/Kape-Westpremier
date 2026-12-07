"""Golden price table for the hotel's confirmed board rates.

One server-side pricing function feeds the quote endpoint, the stored booking,
the payment amount and the confirmation record.  These tests lock the total for
every room type, board plan, guest count and stay length against a hand-worked
value so a future refactor cannot quietly change what the guest pays.
"""

from __future__ import annotations

from datetime import date, timedelta
from decimal import Decimal

import pytest

from apps.bookings.models import Booking
from apps.common.utils import hotel_today
from apps.payments.models import Payment
from apps.rates.models import MealPlan, RatePlan, Season
from apps.rooms.models import Room, RoomType

pytestmark = pytest.mark.django_db


# Confirmed hotel table: one-guest board supplement per room, per night.
BOARDS = {
    "breakfast": (Decimal("1000.00"), "Bed & breakfast"),
    "half-board": (Decimal("2500.00"), "Half board"),
    "full-board": (Decimal("4000.00"), "Full board"),
}

# Confirmed one-guest base rates. Twin uses the Deluxe rate; En-suite is the
# Executive Suite.
ROOM_TYPES = {
    "superior": Decimal("6000.00"),
    "deluxe": Decimal("6000.00"),
    "twin": Decimal("6000.00"),
    "en-suite": Decimal("9000.00"),
}

EXTRA_GUEST_PER_NIGHT = Decimal("1500.00")
CANCELLATION_CUTOFF_HOURS = 24


@pytest.fixture
def golden_hotel(db):
    """A complete rate table with enough physical rooms for one test booking."""

    meals: dict[str, MealPlan] = {}
    for sort_order, (code, (supplement, name)) in enumerate(BOARDS.items()):
        meals[code] = MealPlan.objects.create(
            code=code,
            name_en=name,
            name_sw=name,
            supplement_per_room_per_night=supplement,
            extra_person_per_night=EXTRA_GUEST_PER_NIGHT,
            active=True,
            sort_order=sort_order,
        )

    rooms: dict[str, RoomType] = {}
    for sort_order, (slug, base_rate) in enumerate(ROOM_TYPES.items()):
        room_type = RoomType.objects.create(
            slug=slug,
            name_en=slug.replace("-", " ").title(),
            name_sw=slug,
            sleeps=3,  # the API golden table also checks a second extra guest
            total_rooms=3,
            website_allotment=3,
            active=True,
            sort_order=sort_order,
        )
        RatePlan.objects.create(
            room_type=room_type,
            code="flexible",
            name="Flexible rate",
            weekday_rate=base_rate,
            weekend_rate=base_rate,
            min_nights=1,
            active=True,
        )
        for number in range(1, 4):
            Room.objects.create(number=f"{slug}-{number}", room_type=room_type)
        rooms[slug] = room_type

    return rooms, meals


def _expected(base_rate: Decimal, supplement: Decimal, guests: int, nights: int):
    board_total = (base_rate + supplement) * nights
    extra_total = EXTRA_GUEST_PER_NIGHT * max(0, guests - 1) * nights
    return int(board_total), int(extra_total), int(board_total + extra_total)


def _assert_breakdown(
    payload: dict,
    *,
    board_total: int,
    extra_total: int,
    guests: int,
    nights: int,
) -> None:
    lines = payload["breakdown_lines"]
    codes = [line["code"] for line in lines]
    assert codes[0] == "board"
    assert lines[0]["amount"] == board_total
    assert lines[0]["nights"] == nights

    if guests > 1:
        assert codes[1] == "extra_guest"
        assert lines[1]["amount"] == extra_total
        assert lines[1]["guests"] == guests - 1
    else:
        assert "extra_guest" not in codes
        assert extra_total == 0

    # Tax is included by default, so no separate tax line or surprise total.
    assert "tax" not in codes
    assert sum(
        -line["amount"] if line["is_deduction"] else line["amount"] for line in lines
    ) == payload["total"]


@pytest.mark.parametrize("slug", sorted(ROOM_TYPES))
@pytest.mark.parametrize("board", sorted(BOARDS))
@pytest.mark.parametrize("guests", [1, 2, 3])
@pytest.mark.parametrize("nights", [1, 2, 3])
def test_golden_price_table_matches_every_booking_surface(
    api, golden_hotel, slug, board, guests, nights
):
    """Quote, booking, payment and confirmation must all agree with the table."""

    rooms, meals = golden_hotel
    room_type = rooms[slug]
    meal_plan = meals[board]
    base_rate = ROOM_TYPES[slug]
    supplement = BOARDS[board][0]
    board_total, extra_total, total = _expected(base_rate, supplement, guests, nights)

    checkin = hotel_today() + timedelta(days=10)
    checkout = checkin + timedelta(days=nights)
    quote_request = {
        "room_type": slug,
        "meal_plan": board,
        "checkin": checkin.isoformat(),
        "checkout": checkout.isoformat(),
        "guests": guests,
    }

    quote_response = api.post(
        "/api/v1/bookings/quote/", quote_request, format="json"
    )
    assert quote_response.status_code == 200, quote_response.content
    quote = quote_response.json()

    assert quote["room_type"] == slug
    assert quote["meal_plan"] == board
    assert quote["nights"] == nights
    assert quote["guests"] == guests
    assert quote["room_base_total"] == int(base_rate * nights)
    assert quote["accommodation_total"] == board_total
    assert quote["extra_guest_total"] == extra_total
    assert quote["meal_total"] == 0
    assert quote["discount_total"] == 0
    assert quote["total"] == total
    assert quote["cancellation_cutoff_hours"] == CANCELLATION_CUTOFF_HOURS
    assert quote["cancellation_policy"]["cutoff_hours"] == CANCELLATION_CUTOFF_HOURS
    assert "24 hours before check-in" in quote["cancellation_policy"]["summary_en"]
    _assert_breakdown(
        quote, board_total=board_total, extra_total=extra_total, guests=guests, nights=nights
    )

    create_response = api.post(
        "/api/v1/bookings/",
        {
            "quote": quote_request,
            "first_name": "Amina",
            "last_name": "Wanjiku",
            "email": "amina@example.com",
            "phone": "0712 345 678",
            "language": "en",
            "consent_privacy": True,
        },
        format="json",
    )
    assert create_response.status_code == 201, create_response.content
    booking = create_response.json()["booking"]
    reference = booking["reference"]

    assert booking["room_type"] == slug
    assert booking["meal_plan"] == board
    assert booking["accommodation_total"] == board_total
    assert booking["extra_guest_total"] == extra_total
    assert booking["meal_total"] == 0
    assert booking["discount_total"] == 0
    assert booking["total"] == total
    _assert_breakdown(
        booking, board_total=board_total, extra_total=extra_total, guests=guests, nights=nights
    )

    stored = Booking.objects.get(reference=reference)
    assert int(stored.total) == total
    assert int(stored.accommodation_total) == board_total
    assert int(stored.extra_guest_total) == extra_total
    assert stored.price_breakdown["total"] == total

    payment_response = api.post(
        f"/api/v1/payments/bookings/{reference}/",
        {
            "method": "mpesa",
            "phone": "0712345678",
            "email": "amina@example.com",
        },
        format="json",
    )
    assert payment_response.status_code == 201, payment_response.content
    payment = payment_response.json()["payment"]
    assert payment["amount"] == total
    assert int(Payment.objects.get(reference=payment["reference"]).amount) == total

    confirmation_response = api.get(
        f"/api/v1/bookings/{reference}/", {"email": "amina@example.com"}
    )
    assert confirmation_response.status_code == 200, confirmation_response.content
    confirmation = confirmation_response.json()
    assert confirmation["total"] == total
    assert confirmation["accommodation_total"] == board_total
    assert confirmation["extra_guest_total"] == extra_total
    assert confirmation["meal_total"] == 0
    assert confirmation["cancellation_policy"]["cutoff_hours"] == CANCELLATION_CUTOFF_HOURS
    _assert_breakdown(
        confirmation,
        board_total=board_total,
        extra_total=extra_total,
        guests=guests,
        nights=nights,
    )


def test_season_rate_flows_through_quote_booking_and_payment(api, golden_hotel):
    """A season override replaces the base nightly rate everywhere."""

    rooms, meals = golden_hotel
    room_type = rooms["superior"]
    plan = room_type.rate_plans.get()
    checkin = _next_monday(hotel_today() + timedelta(days=7))
    checkout = checkin + timedelta(days=1)

    Season.objects.create(
        rate_plan=plan,
        name="Festive season",
        start_date=checkin,
        end_date=checkin,
        weekday_rate=Decimal("7000.00"),
        weekend_rate=Decimal("7500.00"),
        active=True,
    )

    board_total, extra_total, total = _expected(
        Decimal("7000.00"), BOARDS["breakfast"][0], guests=2, nights=1
    )

    quote_request = {
        "room_type": "superior",
        "meal_plan": "breakfast",
        "checkin": checkin.isoformat(),
        "checkout": checkout.isoformat(),
        "guests": 2,
    }
    quote_response = api.post(
        "/api/v1/bookings/quote/", quote_request, format="json"
    )
    assert quote_response.status_code == 200, quote_response.content
    quote = quote_response.json()
    assert quote["nightly_rates"][0]["rate"] == 7000
    assert quote["nightly_rates"][0]["season"] == "Festive season"
    assert quote["accommodation_total"] == board_total
    assert quote["extra_guest_total"] == extra_total
    assert quote["total"] == total

    create_response = api.post(
        "/api/v1/bookings/",
        {
            "quote": quote_request,
            "first_name": "Amina",
            "last_name": "Wanjiku",
            "email": "amina@example.com",
            "phone": "0712 345 678",
            "language": "en",
            "consent_privacy": True,
        },
        format="json",
    )
    assert create_response.status_code == 201, create_response.content
    booking = create_response.json()["booking"]
    assert booking["total"] == total
    assert booking["breakdown_lines"][0]["unit_amount"] == 8000

    payment_response = api.post(
        f"/api/v1/payments/bookings/{booking['reference']}/",
        {
            "method": "mpesa",
            "phone": "0712345678",
            "email": "amina@example.com",
        },
        format="json",
    )
    assert payment_response.status_code == 201, payment_response.content
    assert payment_response.json()["payment"]["amount"] == total


def _next_monday(start: date) -> date:
    """Return the first Monday on or after ``start``."""

    return start + timedelta(days=(0 - start.weekday()) % 7)
