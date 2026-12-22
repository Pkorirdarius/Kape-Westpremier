from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta
from decimal import ROUND_HALF_UP, Decimal

from django.utils import timezone

from apps.common.models import HotelSetting
from apps.common.policies import cancellation_policy_payload
from apps.common.utils import as_kes_int, hotel_now, hotel_tz
from apps.rates.models import LongStayDiscount, MealPlan, RatePlan, Season
from apps.rooms.models import RoomType


class QuoteError(ValueError):
    def __init__(self, message: str, fields: dict | None = None):
        super().__init__(message)
        self.fields = fields or {"detail": message}


def _kes(amount: Decimal | int) -> str:
    """Format a KES amount for server-rendered line detail strings."""

    return f"KES {int(amount):,}"


def _plural(count: int, singular: str, plural: str) -> str:
    return singular if count == 1 else plural


def _board_rate(room_rate: Decimal, meal_plan: MealPlan) -> Decimal:
    return room_rate + meal_plan.supplement_per_room_per_night


def _tax_amounts(
    subtotal: Decimal, *, tax_included: bool, tax_rate_percent: Decimal
) -> tuple[Decimal, Decimal]:
    tax_rate = Decimal(tax_rate_percent or 0)
    if tax_included:
        tax_total = (
            subtotal - (subtotal * Decimal("100") / (Decimal("100") + tax_rate))
            if tax_rate > 0
            else Decimal("0")
        ).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
        return tax_total, subtotal

    tax_total = (subtotal * tax_rate / Decimal("100")).quantize(
        Decimal("1"), rounding=ROUND_HALF_UP
    )
    return tax_total, subtotal + tax_total


def starting_price_for_room_type(room_type: RoomType) -> int | None:
    """Return the lowest active one-guest BB nightly price for guest listings."""

    rate_plan = (
        room_type.rate_plans.filter(active=True).order_by("sort_order", "id").first()
    )
    breakfast = MealPlan.objects.filter(code="breakfast", active=True).first()
    if rate_plan is None or breakfast is None:
        return None

    today = hotel_now().date()
    base_rates = [rate_plan.weekday_rate, rate_plan.weekend_rate]
    for weekday_rate, weekend_rate in rate_plan.seasons.filter(
        active=True, end_date__gte=today
    ).values_list("weekday_rate", "weekend_rate"):
        base_rates.extend((weekday_rate, weekend_rate))

    subtotal = min(_board_rate(rate, breakfast) for rate in base_rates)
    settings_obj = HotelSetting.load()
    _tax_total, total = _tax_amounts(
        subtotal,
        tax_included=settings_obj.tax_included,
        tax_rate_percent=settings_obj.tax_rate_percent,
    )
    return as_kes_int(total)


@dataclass
class Quote:
    room_type: RoomType
    rate_plan: RatePlan
    meal_plan: MealPlan
    checkin: date
    checkout: date
    guests: int
    nights: int
    nightly_rates: list[dict] = field(default_factory=list)
    room_base_total: Decimal = Decimal("0.00")
    accommodation_total: Decimal = Decimal("0.00")
    extra_guest_total: Decimal = Decimal("0.00")
    # Kept for API compatibility. Board is presented as part of the
    # accommodation line, so there is no separate meal charge.
    meal_total: Decimal = Decimal("0.00")
    discount_percent: Decimal = Decimal("0.00")
    discount_total: Decimal = Decimal("0.00")
    tax_total: Decimal = Decimal("0.00")
    total: Decimal = Decimal("0.00")
    tax_included: bool = True
    tax_rate_percent: Decimal = Decimal("0.00")
    cancellation_cutoff_hours: int = 24
    free_cancellation_until: datetime | None = None
    breakdown_lines: list[dict] = field(default_factory=list)

    def as_dict(self) -> dict:
        return {
            "room_type": self.room_type.slug,
            "room_type_name": self.room_type.name_en,
            "rate_plan": self.rate_plan.code,
            "meal_plan": self.meal_plan.code,
            "checkin": self.checkin.isoformat(),
            "checkout": self.checkout.isoformat(),
            "guests": self.guests,
            "nights": self.nights,
            "currency": "KES",
            "nightly_rates": self.nightly_rates,
            "room_base_total": as_kes_int(self.room_base_total),
            "accommodation_total": as_kes_int(self.accommodation_total),
            "extra_guest_total": as_kes_int(self.extra_guest_total),
            "meal_total": as_kes_int(self.meal_total),
            "discount_percent": float(self.discount_percent),
            "discount_total": as_kes_int(self.discount_total),
            "tax_total": as_kes_int(self.tax_total),
            "tax_included": self.tax_included,
            "tax_rate_percent": float(self.tax_rate_percent),
            "total": as_kes_int(self.total),
            "breakdown_lines": self.breakdown_lines,
            "cancellation_cutoff_hours": self.cancellation_cutoff_hours,
            "cancellation_policy": cancellation_policy_payload(
                self.cancellation_cutoff_hours
            ),
            "free_cancellation_until": (
                self.free_cancellation_until.isoformat()
                if self.free_cancellation_until
                else None
            ),
        }


def validate_stay(
    checkin: date,
    checkout: date,
    guests: int,
    *,
    max_nights: int,
) -> int:
    if checkin < hotel_now().date():
        raise QuoteError(
            "Check-in cannot be in the past.", {"checkin": "Choose a future date."}
        )
    if checkout <= checkin:
        raise QuoteError(
            "Check-out must be after check-in.",
            {"checkout": "Check-out must be after check-in."},
        )
    nights = (checkout - checkin).days
    if nights > max_nights:
        raise QuoteError(
            f"Stays are limited to {max_nights} nights.",
            {"checkout": f"Maximum stay is {max_nights} nights."},
        )
    if guests < 1:
        raise QuoteError("At least one guest is required.", {"guests": "Add a guest."})
    return nights


def get_rate_plan(room_type: RoomType, rate_plan_id: int | None = None) -> RatePlan:
    plans = room_type.rate_plans.filter(active=True).order_by("sort_order", "id")
    if rate_plan_id is not None:
        plan = plans.filter(pk=rate_plan_id).first()
        if plan is None:
            raise QuoteError(
                "That rate plan is not available for this room.",
                {"rate_plan": "Choose another rate."},
            )
        return plan
    plan = plans.first()
    if plan is None:
        raise QuoteError(
            "This room has no active rate plan.",
            {"room_type": "This room is not currently bookable."},
        )
    return plan


def is_weekend(night: date) -> bool:
    # Friday and Saturday nights are priced as weekend nights.
    return night.weekday() in (4, 5)


def calculate_quote(
    *,
    room_type: RoomType,
    checkin: date,
    checkout: date,
    guests: int,
    meal_plan: MealPlan,
    rate_plan_id: int | None = None,
    max_nights: int = 30,
    cancellation_cutoff_hours: int = 24,
    tax_included: bool = True,
    tax_rate_percent: Decimal = Decimal("16.00"),
) -> Quote:
    nights = validate_stay(checkin, checkout, guests, max_nights=max_nights)
    if guests > room_type.sleeps:
        raise QuoteError(
            f"{room_type.name_en} sleeps up to {room_type.sleeps} guests.",
            {"guests": f"Maximum {room_type.sleeps} guests for this room."},
        )

    plan = get_rate_plan(room_type, rate_plan_id)
    if nights < plan.min_nights:
        raise QuoteError(
            f"This rate requires at least {plan.min_nights} nights.",
            {"checkout": f"Minimum stay is {plan.min_nights} nights."},
        )

    last_night = checkout - timedelta(days=1)
    seasons = list(
        plan.seasons.filter(
            active=True, start_date__lte=last_night, end_date__gte=checkin
        ).order_by("-priority", "start_date")
    )

    accommodation = Decimal("0.00")
    nightly_rates: list[dict] = []
    nightly_base_rates: list[Decimal] = []
    cursor = checkin
    while cursor < checkout:
        season = next(
            (
                item
                for item in seasons
                if item.start_date <= cursor <= item.end_date
            ),
            None,
        )
        weekend = is_weekend(cursor)
        if season is not None:
            rate = season.weekend_rate if weekend else season.weekday_rate
            label = season.name
        else:
            rate = plan.weekend_rate if weekend else plan.weekday_rate
            label = plan.name
        accommodation += rate
        nightly_base_rates.append(rate)
        nightly_rates.append(
            {
                "date": cursor.isoformat(),
                "rate": as_kes_int(rate),
                "weekend": weekend,
                "season": label,
            }
        )
        cursor += timedelta(days=1)

    # Board rates are quoted for one guest. The supplement is per room per
    # night; each additional guest pays the plan's extra-person charge.  The
    # confirmed hotel rate is therefore base nightly rate + board supplement,
    # not a separate "meals" add-on.
    extra_guests = max(0, guests - 1)
    room_base_total = accommodation
    board_rates = [_board_rate(rate, meal_plan) for rate in nightly_base_rates]
    board_total = sum(board_rates, Decimal("0.00"))
    extra_guest_total = (
        meal_plan.extra_person_per_night * extra_guests * nights
    )
    meal_total = Decimal("0.00")

    discount = (
        LongStayDiscount.objects.filter(
            rate_plan=plan, active=True, min_nights__lte=nights
        )
        .order_by("-min_nights")
        .first()
    )
    discount_percent = discount.percent if discount else Decimal("0.00")
    discount_total = (
        room_base_total * discount_percent / Decimal("100")
    ).quantize(Decimal("1"), rounding=ROUND_HALF_UP)

    subtotal = board_total + extra_guest_total - discount_total
    tax_rate = Decimal(tax_rate_percent or 0)
    tax_total, total = _tax_amounts(
        subtotal,
        tax_included=tax_included,
        tax_rate_percent=tax_rate,
    )

    # Build the guest-facing breakdown once, on the server.  The frontend and
    # every document render these lines verbatim; they never recompute prices.
    room_name_en = room_type.name_en
    room_name_sw = room_type.name_sw or room_type.name_en
    meal_name_en = meal_plan.name_en
    meal_name_sw = meal_plan.name_sw or meal_plan.name_en
    night_word_en = _plural(nights, "night", "nights")
    night_word_sw = "usiku"

    uniform_board_rate = (
        board_rates[0] if board_rates and all(rate == board_rates[0] for rate in board_rates) else None
    )
    if uniform_board_rate is not None:
        board_detail_en = f"{nights} {night_word_en} × {_kes(uniform_board_rate)}"
        board_detail_sw = f"{night_word_sw} {nights} × {_kes(uniform_board_rate)}"
        board_unit_amount = as_kes_int(uniform_board_rate)
    else:
        board_detail_en = f"{nights} {night_word_en} (season rates apply)"
        board_detail_sw = f"{night_word_sw} {nights} (viwango vya msimu vinatumika)"
        board_unit_amount = None

    breakdown_lines: list[dict] = [
        {
            "code": "board",
            "description_en": f"{room_name_en}, {meal_name_en}",
            "description_sw": f"{room_name_sw}, {meal_name_sw}",
            "detail_en": board_detail_en,
            "detail_sw": board_detail_sw,
            "quantity": nights,
            "nights": nights,
            "guests": 0,
            "unit_amount": board_unit_amount,
            "amount": as_kes_int(board_total),
            "is_deduction": False,
        }
    ]

    if extra_guests > 0 and meal_plan.extra_person_per_night > 0:
        extra_rate = meal_plan.extra_person_per_night
        breakdown_lines.append(
            {
                "code": "extra_guest",
                "description_en": "Extra guest",
                "description_sw": "Mgeni wa ziada",
                "detail_en": (
                    f"{extra_guests} {_plural(extra_guests, 'guest', 'guests')} × "
                    f"{nights} {night_word_en} × {_kes(extra_rate)}"
                ),
                "detail_sw": (
                    f"mgeni {extra_guests} × {night_word_sw} {nights} × "
                    f"{_kes(extra_rate)}"
                ),
                "quantity": extra_guests * nights,
                "nights": nights,
                "guests": extra_guests,
                "unit_amount": as_kes_int(extra_rate),
                "amount": as_kes_int(extra_guest_total),
                "is_deduction": False,
            }
        )

    if discount_total > 0:
        percent_text = f"{discount_percent.normalize():f}"
        breakdown_lines.append(
            {
                "code": "discount",
                "description_en": "Long-stay discount",
                "description_sw": "Punguzo la kukaa muda mrefu",
                "detail_en": f"{percent_text}% off room base",
                "detail_sw": f"{percent_text}% ya bei ya chumba",
                "quantity": 1,
                "nights": 0,
                "guests": 0,
                "unit_amount": as_kes_int(discount_total),
                "amount": as_kes_int(discount_total),
                "is_deduction": True,
            }
        )

    if not tax_included and tax_total > 0:
        tax_text = f"{tax_rate.normalize():f}"
        breakdown_lines.append(
            {
                "code": "tax",
                "description_en": "VAT & service charge",
                "description_sw": "VAT na ada ya huduma",
                "detail_en": f"{tax_text}%",
                "detail_sw": f"{tax_text}%",
                "quantity": 1,
                "nights": 0,
                "guests": 0,
                "unit_amount": as_kes_int(tax_total),
                "amount": as_kes_int(tax_total),
                "is_deduction": False,
            }
        )

    arrival = datetime.combine(checkin, time.min, tzinfo=hotel_tz())
    cutoff = arrival - timedelta(hours=cancellation_cutoff_hours)

    return Quote(
        room_type=room_type,
        rate_plan=plan,
        meal_plan=meal_plan,
        checkin=checkin,
        checkout=checkout,
        guests=guests,
        nights=nights,
        nightly_rates=nightly_rates,
        room_base_total=room_base_total,
        accommodation_total=board_total,
        extra_guest_total=extra_guest_total,
        meal_total=meal_total,
        discount_percent=discount_percent,
        discount_total=discount_total,
        tax_total=tax_total,
        total=total,
        tax_included=tax_included,
        tax_rate_percent=tax_rate,
        cancellation_cutoff_hours=cancellation_cutoff_hours,
        free_cancellation_until=cutoff,
        breakdown_lines=breakdown_lines,
    )
