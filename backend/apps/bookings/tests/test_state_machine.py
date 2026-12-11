from datetime import timedelta

import pytest
from django.db import transaction
from django.test.utils import captureOnCommitCallbacks
from django.utils import timezone

from apps.bookings.models import BookingStatus
from apps.bookings.state import (
    IllegalTransition,
    restore_booking_status,
    transition_booking,
)
from apps.common.models import AuditLog

pytestmark = pytest.mark.django_db


def _book(create_booking, room_type, meal_plan, stay_dates, email="guest@example.com"):
    checkin, checkout = stay_dates
    return create_booking(
        room_type=room_type,
        meal_plan=meal_plan,
        checkin=checkin,
        checkout=checkout,
        guests=1,
        first_name="Test",
        last_name="Guest",
        email=email,
        phone="+254712000001",
        consent_privacy=True,
    )[0]


def test_transition_uses_refreshed_database_status(
    room_type, meal_plan, stay_dates, monkeypatch
):
    from apps.bookings.services.bookings import create_booking
    from apps.bookings.models import Booking

    booking = _book(create_booking, room_type, meal_plan, stay_dates)
    stale = Booking.objects.get(pk=booking.pk)
    Booking.objects.filter(pk=booking.pk).update(status=BookingStatus.PENDING_PAYMENT)

    transition_booking(stale, BookingStatus.PENDING_CONFIRMATION)

    stale.refresh_from_db()
    assert stale.status == BookingStatus.PENDING_CONFIRMATION


def test_decline_transition_notifies_guest(
    room_type, meal_plan, stay_dates, monkeypatch
):
    from apps.bookings.services.bookings import create_booking
    from apps.notifications import services

    booking = _book(create_booking, room_type, meal_plan, stay_dates)
    called = []
    monkeypatch.setattr(
        services,
        "notify_booking_declined",
        lambda _booking: called.append(True),
    )

    with captureOnCommitCallbacks(execute=True):
        transition_booking(booking, BookingStatus.PENDING_PAYMENT)
        transition_booking(booking, BookingStatus.PENDING_CONFIRMATION)
        transition_booking(booking, BookingStatus.DECLINED)

    assert called == [True]


def test_pending_confirmation_transition_alerts_front_desk(
    room_type, meal_plan, stay_dates, monkeypatch
):
    from apps.bookings.services.bookings import create_booking
    from apps.notifications import services

    booking = _book(create_booking, room_type, meal_plan, stay_dates)
    called = []
    monkeypatch.setattr(
        services,
        "notify_new_paid_booking",
        lambda _booking: called.append(True),
    )

    with captureOnCommitCallbacks(execute=True):
        transition_booking(booking, BookingStatus.PENDING_PAYMENT)
        transition_booking(booking, BookingStatus.PENDING_CONFIRMATION)

    assert called == [True]


def test_notification_error_does_not_roll_back_status(
    room_type, meal_plan, stay_dates, monkeypatch
):
    from apps.bookings.services.bookings import create_booking
    from apps.notifications import services

    booking = _book(create_booking, room_type, meal_plan, stay_dates)
    transition_booking(booking, BookingStatus.PENDING_PAYMENT)
    transition_booking(booking, BookingStatus.PENDING_CONFIRMATION)

    def fail_notification(_booking):
        raise RuntimeError("notification unavailable")

    monkeypatch.setattr(services, "notify_booking_confirmed", fail_notification)
    with pytest.MonkeyPatch.context() as context:
        context.setattr(services, "notify_booking_confirmed", fail_notification)
        transition_booking(booking, BookingStatus.CONFIRMED)

    booking.refresh_from_db()
    assert booking.status == BookingStatus.CONFIRMED


def test_notification_is_not_sent_when_surrounding_transaction_rolls_back(
    room_type, meal_plan, stay_dates, monkeypatch
):
    from apps.bookings.services.bookings import create_booking
    from apps.notifications import services

    booking = _book(create_booking, room_type, meal_plan, stay_dates)
    transition_booking(booking, BookingStatus.PENDING_PAYMENT)
    transition_booking(booking, BookingStatus.PENDING_CONFIRMATION)
    called = []
    monkeypatch.setattr(
        services,
        "notify_booking_confirmed",
        lambda _booking: called.append(True),
    )

    try:
        with transaction.atomic():
            transition_booking(booking, BookingStatus.CONFIRMED)
            raise RuntimeError("force rollback")
    except RuntimeError:
        pass

    assert called == []
    booking.refresh_from_db()
    assert booking.status == BookingStatus.PENDING_CONFIRMATION


def test_restore_held_sets_fresh_expiry_and_writes_audit(
    room_type, meal_plan, stay_dates, hotel
):
    from apps.bookings.services.bookings import create_booking

    booking = _book(create_booking, room_type, meal_plan, stay_dates)
    booking.cancelled_at = timezone.now()
    booking.declined_at = timezone.now()
    booking.expired_at = timezone.now()
    booking.save(
        update_fields=("cancelled_at", "declined_at", "expired_at")
    )

    restored = restore_booking_status(
        booking,
        BookingStatus.HELD,
        reason="Front desk undo",
    )

    restored.refresh_from_db()
    assert restored.status == BookingStatus.HELD
    assert restored.hold_expires_at > timezone.now()
    assert restored.cancelled_at is None
    assert restored.declined_at is None
    assert restored.expired_at is None
    assert AuditLog.objects.filter(
        action="booking.restored",
        entity_type="booking",
        entity_id=str(restored.pk),
    ).exists()


def test_restore_rejects_when_room_is_taken(
    single_room_type, meal_plan, stay_dates
):
    from apps.bookings.services.bookings import create_booking

    booking = _book(create_booking, single_room_type, meal_plan, stay_dates)
    transition_booking(booking, BookingStatus.PENDING_PAYMENT)
    transition_booking(booking, BookingStatus.PENDING_CONFIRMATION)
    transition_booking(booking, BookingStatus.DECLINED)

    second = _book(
        create_booking,
        single_room_type,
        meal_plan,
        stay_dates,
        email="second@example.com",
    )
    booking.room = None
    booking.save(update_fields=("room",))

    with pytest.raises(IllegalTransition):
        restore_booking_status(
            booking,
            BookingStatus.PENDING_CONFIRMATION,
        )


def test_idempotent_create_reuses_stored_quote(
    room_type, meal_plan, stay_dates
):
    from apps.bookings.services.bookings import create_booking

    checkin, checkout = stay_dates
    kwargs = {
        "room_type": room_type,
        "meal_plan": meal_plan,
        "checkin": checkin,
        "checkout": checkout,
        "guests": 1,
        "first_name": "Amina",
        "last_name": "Otieno",
        "email": "amina@example.com",
        "phone": "0712 345 678",
        "consent_privacy": True,
        "client_request_id": "repeat-create-123",
    }
    first, first_quote = create_booking(**kwargs)
    replay, replay_quote = create_booking(**kwargs)

    assert replay.pk == first.pk
    assert replay_quote.total == first_quote.total
    assert replay_quote.as_dict()["total"] == first_quote.as_dict()["total"]
    assert replay.price_breakdown["total"] == first.price_breakdown["total"]


@pytest.mark.parametrize(
    "paid_status",
    (BookingStatus.PENDING_CONFIRMATION, BookingStatus.CONFIRMED),
)
def test_cancel_paid_requires_override_after_deadline(
    room_type, meal_plan, stay_dates, hotel, paid_status
):
    from apps.bookings.services.bookings import (
        CancellationError,
        cancel_booking,
        create_booking,
    )

    booking = _book(create_booking, room_type, meal_plan, stay_dates)
    transition_booking(booking, BookingStatus.PENDING_PAYMENT)
    transition_booking(booking, BookingStatus.PENDING_CONFIRMATION)
    if paid_status == BookingStatus.CONFIRMED:
        transition_booking(booking, BookingStatus.CONFIRMED)

    booking.free_cancellation_until = timezone.now() - timedelta(minutes=1)
    booking.save(update_fields=("free_cancellation_until",))

    with pytest.raises(CancellationError):
        cancel_booking(booking)

    assert cancel_booking(booking, staff_override=True).status == BookingStatus.CANCELLED


def test_payment_hold_can_only_extend_active_hold(
    room_type, meal_plan, stay_dates
):
    from apps.bookings.services.bookings import (
        create_booking,
        extend_hold_for_bank_transfer,
        extend_hold_for_payment,
    )

    booking = _book(create_booking, room_type, meal_plan, stay_dates)
    original = booking.hold_expires_at

    booking = extend_hold_for_payment(booking, 30)
    assert booking.hold_expires_at >= original

    transition_booking(booking, BookingStatus.CANCELLED)
    with pytest.raises(ValueError):
        extend_hold_for_payment(booking, 30)
    with pytest.raises(ValueError):
        extend_hold_for_bank_transfer(booking)


def test_secure_inventory_reinstates_late_payment(
    room_type, meal_plan, stay_dates
):
    from apps.bookings.services.bookings import (
        create_booking,
        secure_inventory_for_paid_booking,
    )

    booking = _book(create_booking, room_type, meal_plan, stay_dates)
    transition_booking(booking, BookingStatus.EXPIRED)

    assert secure_inventory_for_paid_booking(booking) is True
    booking.refresh_from_db()
    assert booking.status == BookingStatus.PENDING_PAYMENT
    assert booking.room is not None


def test_secure_inventory_rejects_late_payment_when_full(
    single_room_type, meal_plan, stay_dates
):
    from apps.bookings.services.bookings import (
        create_booking,
        secure_inventory_for_paid_booking,
    )

    booking = _book(create_booking, single_room_type, meal_plan, stay_dates)
    transition_booking(booking, BookingStatus.EXPIRED)

    another = _book(
        create_booking,
        single_room_type,
        meal_plan,
        stay_dates,
        email="second@example.com",
    )
    transition_booking(another, BookingStatus.PENDING_PAYMENT)
    transition_booking(another, BookingStatus.PENDING_CONFIRMATION)

    assert secure_inventory_for_paid_booking(booking) is False


def test_secure_inventory_moves_lapsed_unswept_hold_when_room_is_resold(
    room_type, meal_plan, stay_dates
):
    from apps.bookings.services.bookings import (
        create_booking,
        secure_inventory_for_paid_booking,
    )

    first = _book(create_booking, room_type, meal_plan, stay_dates)
    first.hold_expires_at = timezone.now() - timedelta(minutes=1)
    first.save(update_fields=("hold_expires_at",))

    second = _book(
        create_booking,
        room_type,
        meal_plan,
        stay_dates,
        email="second@example.com",
    )
    transition_booking(second, BookingStatus.PENDING_PAYMENT)
    transition_booking(second, BookingStatus.PENDING_CONFIRMATION)

    assert secure_inventory_for_paid_booking(first) is True
    first.refresh_from_db()
    assert first.room is not None
    assert first.room_id != second.room_id


def test_secure_inventory_duplicate_call_returns_true_without_changes(
    room_type, meal_plan, stay_dates
):
    from apps.bookings.services.bookings import (
        create_booking,
        secure_inventory_for_paid_booking,
    )

    booking = _book(create_booking, room_type, meal_plan, stay_dates)
    transition_booking(booking, BookingStatus.PENDING_PAYMENT)
    transition_booking(booking, BookingStatus.PENDING_CONFIRMATION)
    room_id = booking.room_id

    assert secure_inventory_for_paid_booking(booking) is True
    booking.refresh_from_db()
    assert booking.room_id == room_id
