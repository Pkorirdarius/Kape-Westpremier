from __future__ import annotations

import logging
from datetime import datetime, time, timedelta
from decimal import Decimal

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone

from apps.common.models import HotelSetting
from apps.common.policies import cancellation_policy
from apps.common.utils import (
    hotel_now,
    hotel_tz,
    normalise_kenyan_phone,
    unique_reference,
)
from apps.rates.models import MealPlan
from apps.rooms.room_release import (
    occupied_room_blocks_checkin,
    room_release_at,
)

from ..models import Booking, BookingStatus, INVENTORY_STATUSES
from ..state import transition_booking
from .availability import _active_inventory_bookings, available_rooms
from .pricing import Quote, QuoteError, calculate_quote

logger = logging.getLogger(__name__)

HOLD_STATUSES = (BookingStatus.HELD, BookingStatus.PENDING_PAYMENT)


def _quote_from_stored_breakdown(booking: Booking) -> Quote:
    """Rehydrate a replayed booking from immutable stored totals and metadata."""
    breakdown = booking.price_breakdown if isinstance(booking.price_breakdown, dict) else {}

    def _decimal(value) -> Decimal:
        return Decimal(str(value or "0"))

    return Quote(
        room_type=booking.room_type,
        rate_plan=booking.rate_plan,
        meal_plan=booking.meal_plan,
        checkin=booking.checkin,
        checkout=booking.checkout,
        guests=booking.guests,
        nights=booking.nights,
        nightly_rates=breakdown.get("nightly_rates", []),
        room_base_total=_decimal(breakdown.get("room_base_total")),
        accommodation_total=booking.accommodation_total,
        extra_guest_total=booking.extra_guest_total,
        meal_total=booking.meal_total,
        discount_percent=Decimal(str(breakdown.get("discount_percent") or "0")),
        discount_total=booking.discount_total,
        tax_total=_decimal(breakdown.get("tax_total")),
        total=booking.total,
        tax_included=breakdown.get("tax_included", True),
        tax_rate_percent=Decimal(str(breakdown.get("tax_rate_percent") or "0")),
        cancellation_cutoff_hours=booking.cancellation_cutoff_hours,
        free_cancellation_until=booking.free_cancellation_until,
        breakdown_lines=breakdown.get("breakdown_lines", []),
    )

def _pick_available_room(room_type, checkin, checkout, *, exclude_booking_id=None):
    """Pick a numbered room that is not reserved or manually marked occupied."""

    from apps.rooms.models import Room

    reserved_ids = set(
        _active_inventory_bookings(room_type, checkin, checkout)
        .exclude(pk=exclude_booking_id)
        .exclude(room__isnull=True)
        .values_list("room_id", flat=True)
    )
    release_start = timezone.make_aware(
        datetime.combine(checkin, time.min), hotel_tz()
    )
    today = hotel_now().date()
    physical_hold_candidates = Booking.objects.filter(
        room_type=room_type,
        status__in=(BookingStatus.PENDING_CONFIRMATION, BookingStatus.CONFIRMED),
        room__isnull=False,
        room_released_at__isnull=True,
        checkin__lt=checkout,
    ).filter(
        Q(checkout__gt=checkin)
        | Q(
            checkout__gte=checkin
            - timedelta(days=settings.ROOM_RELEASE_DAY_OFFSET)
        )
        | Q(room_release_override_at__gte=release_start)
        | Q(checkin__lte=today, checked_out_at__isnull=True)
    )
    for booking in physical_hold_candidates.exclude(pk=exclude_booking_id):
        if (
            booking.checkin <= today
            and booking.checked_out_at is None
            and not settings.AUTO_RELEASE_WITHOUT_CHECKOUT
        ):
            reserved_ids.add(booking.room_id)
            continue
        release_date = room_release_at(booking).astimezone(hotel_tz()).date()
        if booking.checkout <= checkout and release_date >= checkin:
            reserved_ids.add(booking.room_id)

    qs = Room.objects.filter(room_type=room_type).exclude(id__in=reserved_ids)
    occupied_ids = [
        room.pk
        for room in Room.objects.filter(
            room_type=room_type, status=Room.Status.OCCUPIED
        )
        if occupied_room_blocks_checkin(room, checkin)
    ]
    qs = qs.exclude(id__in=occupied_ids)
    return qs.order_by("number").first()


class SoldOutError(ValueError):
    pass


class NoFreeRoomAllocationError(SoldOutError):
    pass


class CancellationError(ValueError):
    pass


@transaction.atomic
def create_booking(
    *,
    room_type,
    meal_plan: MealPlan,
    checkin,
    checkout,
    guests: int,
    first_name: str,
    last_name: str,
    email: str,
    phone: str,
    country: str = "",
    notes: str = "",
    language: str = "en",
    consent_privacy: bool = False,
    rate_plan_id: int | None = None,
    source: str = Booking.Source.WEBSITE,
    created_by=None,
    guest_ip: str | None = None,
    request_id: str = "",
    client_request_id: str | None = None,
) -> tuple[Booking, Quote]:
    """Create a held booking atomically.

    The RoomType row is locked for the duration of the availability check and
    insert. On Postgres this serialises two guests competing for the last room;
    the second request re-checks availability after the lock is released and
    receives SoldOutError instead of overselling.
    """

    from apps.rooms.models import RoomType

    if client_request_id:
        existing = Booking.objects.filter(
            client_request_id=client_request_id
        ).first()
        if existing is not None:
            return existing, _quote_from_stored_breakdown(existing)

    locked = RoomType.objects.select_for_update().get(pk=room_type.pk)
    settings_obj = HotelSetting.load()

    quote = calculate_quote(
        room_type=locked,
        checkin=checkin,
        checkout=checkout,
        guests=guests,
        meal_plan=meal_plan,
        rate_plan_id=rate_plan_id,
        max_nights=settings_obj.max_nights_per_booking,
        cancellation_cutoff_hours=settings_obj.cancellation_cutoff_hours,
        tax_included=settings_obj.tax_included,
        tax_rate_percent=settings_obj.tax_rate_percent,
    )

    available = available_rooms(locked, checkin, checkout)
    if available < 1:
        raise SoldOutError("That room type has just sold out for these dates.")

    assigned_room = _pick_available_room(
        locked, checkin, checkout, exclude_booking_id=None
    )
    if assigned_room is None:
        raise NoFreeRoomAllocationError(
            "No free room to allocate for those dates. Please contact the front desk."
        )

    now = timezone.now()
    try:
        with transaction.atomic():
            booking = Booking.objects.create(
                reference=unique_reference(Booking, "WP"),
                client_request_id=client_request_id or None,
                room_type=locked,
                room=assigned_room,
                rate_plan=quote.rate_plan,
                meal_plan=meal_plan,
                checkin=checkin,
                checkout=checkout,
                guests=guests,
                first_name=first_name.strip(),
                last_name=last_name.strip(),
                email=email.strip(),
                phone=normalise_kenyan_phone(phone),
                country=country.strip(),
                notes=notes.strip(),
                language=language if language in ("en", "sw") else "en",
                consent_privacy=consent_privacy,
                guest_ip=guest_ip,
                status=BookingStatus.HELD,
                source=source,
                accommodation_total=quote.accommodation_total,
                extra_guest_total=quote.extra_guest_total,
                meal_total=quote.meal_total,
                discount_total=quote.discount_total,
                total=quote.total,
                price_breakdown=quote.as_dict(),
                cancellation_cutoff_hours=settings_obj.cancellation_cutoff_hours,
                free_cancellation_until=quote.free_cancellation_until,
                hold_expires_at=now + timedelta(minutes=settings_obj.hold_ttl_minutes),
                created_by=created_by,
            )
    except IntegrityError:
        if client_request_id:
            existing = Booking.objects.get(client_request_id=client_request_id)
            return existing, _quote_from_stored_breakdown(existing)
        raise

    if consent_privacy:
        from apps.common.consent import record_consent
        from apps.common.models import ConsentRecord

        record_consent(
            scope=ConsentRecord.Scope.BOOKING_PRIVACY,
            subject=booking.email,
            reference=booking.reference,
            language=booking.language,
        )

    from ..models import BookingStatusEvent

    BookingStatusEvent.objects.create(
        booking=booking,
        from_status="",
        to_status=BookingStatus.HELD,
        reason="Booking created",
        actor=created_by if getattr(created_by, "is_authenticated", False) else None,
        request_id=request_id,
    )
    return booking, quote


def extend_hold_for_bank_transfer(booking: Booking) -> Booking:
    if booking.status not in HOLD_STATUSES:
        raise ValueError("Only held or pending-payment bookings can be extended.")
    settings_obj = HotelSetting.load()
    proposed = timezone.now() + timedelta(hours=settings_obj.bank_transfer_hold_hours)
    if not booking.hold_expires_at or proposed > booking.hold_expires_at:
        booking.hold_expires_at = proposed
    booking.save(update_fields=("hold_expires_at", "updated_at"))
    return booking


def extend_hold_for_payment(booking: Booking, minutes: int) -> Booking:
    if booking.status not in HOLD_STATUSES:
        raise ValueError("Only held or pending-payment bookings can be extended.")
    proposed = timezone.now() + timedelta(minutes=max(0, minutes))
    if not booking.hold_expires_at or proposed > booking.hold_expires_at:
        booking.hold_expires_at = proposed
    booking.save(update_fields=("hold_expires_at", "updated_at"))
    return booking


def verify_contact(booking: Booking, email: str = "", phone: str = "") -> bool:
    if email and booking.email.lower() == email.strip().lower():
        return True
    if phone:
        try:
            normalised = normalise_kenyan_phone(phone)
        except ValueError:
            return False
        return booking.phone == normalised
    return False


def lookup_booking(reference: str, email: str = "", phone: str = "") -> Booking | None:
    booking = Booking.objects.filter(reference__iexact=reference.strip()).first()
    if booking is None:
        return None
    if not (email or phone):
        return None
    return booking if verify_contact(booking, email=email, phone=phone) else None


def cancel_booking(
    booking: Booking,
    *,
    reason: str = "Cancelled by guest",
    actor=None,
    request=None,
    request_id: str = "",
    staff_override: bool = False,
) -> Booking:
    if booking.status in (
        BookingStatus.CANCELLED,
        BookingStatus.DECLINED,
        BookingStatus.EXPIRED,
    ):
        raise CancellationError("This booking is no longer active.")
    if booking.status in (
        BookingStatus.CONFIRMED,
        BookingStatus.PENDING_CONFIRMATION,
    ) and not staff_override:
        if not booking.free_cancellation_until or hotel_now() > booking.free_cancellation_until:
            policy = cancellation_policy(
                booking.cancellation_cutoff_hours, booking.language
            )
            raise CancellationError(
                "The free cancellation deadline has passed. Contact the front desk. "
                + policy["summary"]
            )
    return transition_booking(
        booking,
        BookingStatus.CANCELLED,
        actor=actor,
        reason=reason,
        request=request,
        request_id=request_id,
    )


def expire_stale_holds(*, batch_size: int = 500) -> int:
    """Release expired holds. Safe to run repeatedly from a background job."""
    ids = list(
        Booking.objects.filter(
            status__in=HOLD_STATUSES,
            hold_expires_at__lte=timezone.now(),
        )
        .order_by("hold_expires_at")
        .values_list("pk", flat=True)[:batch_size]
    )
    count = 0
    for pk in ids:
        try:
            with transaction.atomic():
                booking = Booking.objects.select_for_update().get(pk=pk)
                if (
                    booking.status not in HOLD_STATUSES
                    or not booking.hold_expires_at
                    or booking.hold_expires_at > timezone.now()
                ):
                    continue
                transition_booking(
                    booking,
                    BookingStatus.EXPIRED,
                    reason="Payment window expired",
                )
                count += 1
        except Exception:
            logger.exception("Expiry failed for booking %s", pk)
    return count


@transaction.atomic
def secure_inventory_for_paid_booking(booking: Booking) -> bool:
    from apps.rooms.models import RoomType
    from ..state import IllegalTransition, restore_booking_status

    RoomType.objects.select_for_update().get(pk=booking.room_type_id)
    booking.refresh_from_db()

    if booking.status in (
        BookingStatus.PENDING_CONFIRMATION,
        BookingStatus.CONFIRMED,
    ):
        return True

    if booking.status == BookingStatus.EXPIRED:
        if available_rooms(booking.room_type, booking.checkin, booking.checkout) < 1:
            return False
        try:
            restore_booking_status(
                booking,
                BookingStatus.PENDING_PAYMENT,
                reason="Late payment received",
            )
        except IllegalTransition:
            return False
        return True

    if booking.status in HOLD_STATUSES:
        now = timezone.now()
        if booking.hold_expires_at and booking.hold_expires_at > now:
            return True

        conflict = False
        if booking.room_id:
            conflict = Booking.objects.filter(
                room_id=booking.room_id,
                checkin__lt=booking.checkout,
                checkout__gt=booking.checkin,
            ).filter(
                Q(status__in=(BookingStatus.PENDING_CONFIRMATION, BookingStatus.CONFIRMED))
                | Q(status__in=HOLD_STATUSES, hold_expires_at__gt=now)
            )
            conflict = (
                conflict
                .exclude(pk=booking.pk)
                .exists()
            )
        if booking.room_id is None or conflict:
            room = _pick_available_room(
                booking.room_type,
                booking.checkin,
                booking.checkout,
                exclude_booking_id=booking.pk,
            )
            if room is None:
                return False
            booking.room = room
            booking.save(update_fields=("room", "updated_at"))
        return True

    return False


def quote_for_request(
    *,
    room_type,
    meal_plan: MealPlan,
    checkin,
    checkout,
    guests: int,
    rate_plan_id: int | None = None,
) -> Quote:
    settings_obj = HotelSetting.load()
    return calculate_quote(
        room_type=room_type,
        checkin=checkin,
        checkout=checkout,
        guests=guests,
        meal_plan=meal_plan,
        rate_plan_id=rate_plan_id,
        max_nights=settings_obj.max_nights_per_booking,
        cancellation_cutoff_hours=settings_obj.cancellation_cutoff_hours,
        tax_included=settings_obj.tax_included,
        tax_rate_percent=settings_obj.tax_rate_percent,
    )


__all__ = [
    "CancellationError",
    "QuoteError",
    "SoldOutError",
    "cancel_booking",
    "create_booking",
    "expire_stale_holds",
    "extend_hold_for_bank_transfer",
    "extend_hold_for_payment",
    "lookup_booking",
    "quote_for_request",
    "secure_inventory_for_paid_booking",
    "verify_contact",
]
