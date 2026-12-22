from __future__ import annotations

from datetime import timedelta

import pytest

from apps.bookings.models import Booking, BookingStatus
from apps.bookings.state import transition_booking
from apps.common.utils import hotel_today
from apps.payments.models import Payment, PaymentWebhookEvent, Refund
from apps.payments.services import complete_payment

pytestmark = pytest.mark.django_db


def test_gym_payment_phone_must_match_the_created_pass(api):
    created = api.post(
        "/api/v1/facilities/gym/day-passes/",
        {
            "date": (hotel_today() + timedelta(days=1)).isoformat(),
            "full_name": "Amina Otieno",
            "phone": "0712 345 678",
            "email": "",
            "payment_method": "mpesa",
        },
        format="json",
    )
    assert created.status_code == 201, created.content
    day_pass = created.json()["day_pass"]

    matching = api.post(
        f"/api/v1/payments/gym/day-passes/{day_pass['reference']}/",
        {
            "method": "mpesa",
            "phone": day_pass["phone"],
            "idempotency_key": "gym-phone-match",
        },
        format="json",
    )
    assert matching.status_code == 201, matching.content

    mismatching = api.post(
        f"/api/v1/payments/gym/day-passes/{day_pass['reference']}/",
        {
            "method": "mpesa",
            "phone": "254799999999",
            "idempotency_key": "gym-phone-mismatch",
        },
        format="json",
    )
    assert mismatching.status_code == 404


def _create_booking(api, payload):
    response = api.post("/api/v1/bookings/", payload, format="json")
    assert response.status_code == 201, response.content
    return response.json()["booking"]["reference"]


def _initiate(api, reference, **body):
    return api.post(
        f"/api/v1/payments/bookings/{reference}/",
        body,
        format="json",
    )


def test_bank_transfer_extends_hold_beyond_stay_hold(api, booking_payload):
    from apps.common.models import HotelSetting
    hs = HotelSetting.load()
    hs.bank_name = "Equity Bank Kenya"
    hs.bank_account_name = "Test Account"
    hs.bank_account_number = "0123456789"
    hs.bank_branch = "Kapenguria"
    hs.bank_instructions_en = "Use your booking reference as payment narration."
    hs.bank_instructions_sw = "Tumia nambari ya uhifadhi kama maelezo ya malipo."
    hs.save()
    reference = _create_booking(api, booking_payload)
    booking = Booking.objects.get(reference=reference)
    standard_hold = booking.hold_expires_at

    response = _initiate(
        api, reference, method="bank_transfer", email="amina@example.com"
    )

    assert response.status_code == 201, response.content
    booking.refresh_from_db()
    assert booking.status == BookingStatus.PENDING_PAYMENT
    # Bank transfers need a much longer window than the 15-minute online hold.
    assert booking.hold_expires_at > standard_hold
    assert booking.hold_expires_at >= booking.created_at + timedelta(hours=12)

    payment = Payment.objects.get(reference=response.json()["payment"]["reference"])
    assert payment.status == Payment.Status.PENDING
    assert payment.provider == Payment.Provider.BANK_TRANSFER


def test_sandbox_completion_moves_booking_to_pending_confirmation(
    api, booking_payload
):
    reference = _create_booking(api, booking_payload)
    initiated = _initiate(
        api,
        reference,
        method="card",
        email="amina@example.com",
    )
    assert initiated.status_code == 201, initiated.content
    payment_reference = initiated.json()["payment"]["reference"]

    response = api.post(
        f"/api/v1/payments/{payment_reference}/sandbox-complete/",
        {"success": True},
        format="json",
    )

    assert response.status_code == 200, response.content
    assert response.json()["status"] == Payment.Status.SUCCEEDED

    booking = Booking.objects.get(reference=reference)
    assert booking.status == BookingStatus.PENDING_CONFIRMATION


def test_payment_initiation_is_idempotent(api, booking_payload):
    reference = _create_booking(api, booking_payload)
    body = {
        "method": "card",
        "email": "amina@example.com",
        "idempotency_key": "checkout-123",
    }

    first = _initiate(api, reference, **body)
    second = _initiate(api, reference, **body)

    assert first.status_code == 201
    assert second.status_code == 201
    assert first.json()["payment"]["reference"] == second.json()["payment"]["reference"]
    assert Payment.objects.count() == 1


def _mpesa_payload(
    checkout_id: str, result_code: int = 0, *, amount: int = 1, receipt: str = "TEST123456"
) -> dict:
    callback = {
        "CheckoutRequestID": checkout_id,
        "ResultCode": result_code,
        "ResultDesc": "Processed" if result_code == 0 else "Cancelled",
    }
    if result_code == 0:
        callback["CallbackMetadata"] = {
            "Item": [
                {"Name": "MpesaReceiptNumber", "Value": receipt},
                {"Name": "Amount", "Value": amount},
            ]
        }
    return {"Body": {"stkCallback": callback}}


def _payment_amount(initiated) -> int:
    return int(
        Payment.objects.get(
            reference=initiated.json()["payment"]["reference"]
        ).amount
    )


def test_mpesa_callback_success_is_idempotent(api, booking_payload):
    reference = _create_booking(api, booking_payload)
    initiated = _initiate(
        api,
        reference,
        method="mpesa",
        phone="0712345678",
        email="amina@example.com",
    )
    assert initiated.status_code == 201, initiated.content
    checkout_id = initiated.json()["payment"]["checkout_request_id"]
    assert checkout_id

    payload = _mpesa_payload(checkout_id, amount=_payment_amount(initiated))

    first = api.post("/api/v1/payments/webhooks/mpesa/", payload, format="json")
    second = api.post("/api/v1/payments/webhooks/mpesa/", payload, format="json")

    assert first.status_code == 200, first.content
    assert second.status_code == 200, second.content
    assert PaymentWebhookEvent.objects.count() == 1
    assert PaymentWebhookEvent.objects.get().processed is True

    booking = Booking.objects.get(reference=reference)
    assert booking.status == BookingStatus.PENDING_CONFIRMATION

    payment = Payment.objects.get(reference=initiated.json()["payment"]["reference"])
    assert payment.status == Payment.Status.SUCCEEDED
    assert payment.provider_reference == "TEST123456"


def test_mpesa_callback_failure_marks_payment_failed(api, booking_payload):
    reference = _create_booking(api, booking_payload)
    initiated = _initiate(
        api,
        reference,
        method="mpesa",
        phone="0712345678",
        email="amina@example.com",
    )
    checkout_id = initiated.json()["payment"]["checkout_request_id"]

    response = api.post(
        "/api/v1/payments/webhooks/mpesa/",
        _mpesa_payload(checkout_id, result_code=1032),
        format="json",
    )

    assert response.status_code == 200
    payment = Payment.objects.get(reference=initiated.json()["payment"]["reference"])
    assert payment.status == Payment.Status.FAILED
    assert booking_status(reference) == BookingStatus.PENDING_PAYMENT


def test_mpesa_callback_requires_secret_when_configured(
    api, booking_payload, settings
):
    settings.MPESA_CALLBACK_SECRET = "expected-secret"
    reference = _create_booking(api, booking_payload)
    initiated = _initiate(
        api,
        reference,
        method="mpesa",
        phone="0712345678",
        email="amina@example.com",
    )
    checkout_id = initiated.json()["payment"]["checkout_request_id"]
    payload = _mpesa_payload(
        checkout_id, amount=_payment_amount(initiated)
    )

    rejected = api.post(
        "/api/v1/payments/webhooks/mpesa/",
        payload,
        format="json",
        HTTP_X_CALLBACK_SECRET="wrong",
    )
    assert rejected.status_code == 403

    accepted = api.post(
        "/api/v1/payments/webhooks/mpesa/",
        payload,
        format="json",
        HTTP_X_CALLBACK_SECRET="expected-secret",
    )
    assert accepted.status_code == 200

    # A secret in the URL must never authenticate a callback.
    leaked = api.post(
        "/api/v1/payments/webhooks/mpesa/?secret=expected-secret",
        payload,
        format="json",
    )
    assert leaked.status_code == 403


def test_mpesa_callback_requires_an_allowed_source_ip(
    api, booking_payload, settings
):
    settings.MPESA_CALLBACK_SECRET = ""
    settings.MPESA_ALLOWED_IPS = ["203.0.113.10"]
    reference = _create_booking(api, booking_payload)
    initiated = _initiate(
        api,
        reference,
        method="mpesa",
        phone="0712345678",
        email="amina@example.com",
    )
    checkout_id = initiated.json()["payment"]["checkout_request_id"]
    payload = _mpesa_payload(checkout_id, amount=_payment_amount(initiated))
    url = "/api/v1/payments/webhooks/mpesa/"

    denied = api.post(url, payload, format="json", REMOTE_ADDR="203.0.113.11")
    assert denied.status_code == 403
    assert PaymentWebhookEvent.objects.count() == 0

    accepted = api.post(url, payload, format="json", REMOTE_ADDR="203.0.113.10")
    assert accepted.status_code == 200
    assert PaymentWebhookEvent.objects.count() == 1


def test_mpesa_callback_rejects_spoofed_xff_from_untrusted_source(api, booking_payload, settings):
    settings.MPESA_CALLBACK_SECRET = ""
    settings.MPESA_ALLOWED_IPS = ["196.201.214.200"]
    settings.TRUSTED_PROXY_IPS = ["10.0.0.10"]
    settings.NUM_PROXIES = 1
    reference = _create_booking(api, booking_payload)
    initiated = _initiate(
        api,
        reference,
        method="mpesa",
        phone="0712345678",
        email="amina@example.com",
    )
    checkout_id = initiated.json()["payment"]["checkout_request_id"]
    payload = _mpesa_payload(checkout_id, amount=_payment_amount(initiated))

    denied = api.post(
        "/api/v1/payments/webhooks/mpesa/",
        payload,
        format="json",
        REMOTE_ADDR="198.51.100.99",
        HTTP_X_FORWARDED_FOR="196.201.214.200",
    )

    assert denied.status_code == 403
    assert PaymentWebhookEvent.objects.count() == 0
    assert Payment.objects.get(reference=initiated.json()["payment"]["reference"]).status == Payment.Status.PENDING


def test_mpesa_callback_uses_rightmost_xff_only_for_trusted_proxy(api, booking_payload, settings):
    settings.MPESA_CALLBACK_SECRET = ""
    settings.MPESA_ALLOWED_IPS = ["196.201.214.200"]
    settings.TRUSTED_PROXY_IPS = ["10.0.0.10"]
    settings.NUM_PROXIES = 1
    reference = _create_booking(api, booking_payload)
    initiated = _initiate(
        api,
        reference,
        method="mpesa",
        phone="0712345678",
        email="amina@example.com",
    )
    checkout_id = initiated.json()["payment"]["checkout_request_id"]
    payload = _mpesa_payload(checkout_id, amount=_payment_amount(initiated))

    accepted = api.post(
        "/api/v1/payments/webhooks/mpesa/",
        payload,
        format="json",
        REMOTE_ADDR="10.0.0.10",
        HTTP_X_FORWARDED_FOR="203.0.113.66, 196.201.214.200",
    )

    assert accepted.status_code == 200
    assert Payment.objects.get(reference=initiated.json()["payment"]["reference"]).status == Payment.Status.SUCCEEDED


def test_mpesa_callback_realistic_multi_hop_xff_uses_right_side(api, booking_payload, settings):
    """Nginx-style append: spoofed,leftmost ... ,real-client appended by trusted proxy."""
    settings.MPESA_CALLBACK_SECRET = ""
    settings.MPESA_ALLOWED_IPS = ["196.201.214.200"]
    settings.TRUSTED_PROXY_IPS = ["172.18.0.5"]  # docker proxy/container IP
    settings.NUM_PROXIES = 1
    reference = _create_booking(api, booking_payload)
    initiated = _initiate(
        api,
        reference,
        method="mpesa",
        phone="0712345678",
        email="amina@example.com",
    )
    checkout_id = initiated.json()["payment"]["checkout_request_id"]
    payload = _mpesa_payload(checkout_id, amount=_payment_amount(initiated))

    # Attacker prepends fake Safaricom IP; nginx appends actual peer (real Safaricom).
    accepted = api.post(
        "/api/v1/payments/webhooks/mpesa/",
        payload,
        format="json",
        REMOTE_ADDR="172.18.0.5",
        HTTP_X_FORWARDED_FOR="198.51.100.66, 196.201.214.200",
    )
    assert accepted.status_code == 200
    assert Payment.objects.get(reference=initiated.json()["payment"]["reference"]).status == Payment.Status.SUCCEEDED

    # Same shape but real client is not allowlisted -> rejected.
    reference2 = _create_booking(api, booking_payload)
    initiated2 = _initiate(
        api,
        reference2,
        method="mpesa",
        phone="0712345678",
        email="amina@example.com",
    )
    checkout_id2 = initiated2.json()["payment"]["checkout_request_id"]
    payload2 = _mpesa_payload(checkout_id2, amount=_payment_amount(initiated2))
    denied = api.post(
        "/api/v1/payments/webhooks/mpesa/",
        payload2,
        format="json",
        REMOTE_ADDR="172.18.0.5",
        HTTP_X_FORWARDED_FOR="196.201.214.200, 198.51.100.77",
    )
    assert denied.status_code == 403
    assert Payment.objects.get(reference=initiated2.json()["payment"]["reference"]).status == Payment.Status.PENDING



def test_mpesa_callback_logs_do_not_leak_secrets(api, booking_payload, settings, caplog):
    settings.MPESA_CALLBACK_SECRET = "top-secret-mpesa"
    settings.MPESA_ALLOWED_IPS = []
    caplog.set_level("INFO")
    reference = _create_booking(api, booking_payload)
    initiated = _initiate(
        api,
        reference,
        method="mpesa",
        phone="0712345678",
        email="amina@example.com",
    )
    checkout_id = initiated.json()["payment"]["checkout_request_id"]
    payload = _mpesa_payload(checkout_id, amount=_payment_amount(initiated))

    denied = api.post(
        "/api/v1/payments/webhooks/mpesa/",
        payload,
        format="json",
        HTTP_X_CALLBACK_SECRET="wrong-secret",
    )
    accepted = api.post(
        "/api/v1/payments/webhooks/mpesa/",
        payload,
        format="json",
        HTTP_X_CALLBACK_SECRET="top-secret-mpesa",
    )

    assert denied.status_code == 403
    assert accepted.status_code == 200
    logs = caplog.text
    assert "top-secret-mpesa" not in logs
    assert "wrong-secret" not in logs
    assert "X-Callback-Secret" not in logs

def test_mpesa_replayed_callback_is_idempotent(api, booking_payload, settings):
    settings.MPESA_CALLBACK_SECRET = ""
    settings.MPESA_ALLOWED_IPS = ["203.0.113.10"]
    reference = _create_booking(api, booking_payload)
    initiated = _initiate(
        api,
        reference,
        method="mpesa",
        phone="0712345678",
        email="amina@example.com",
    )
    checkout_id = initiated.json()["payment"]["checkout_request_id"]
    payload = _mpesa_payload(checkout_id, amount=_payment_amount(initiated))
    url = "/api/v1/payments/webhooks/mpesa/"

    first = api.post(url, payload, format="json", REMOTE_ADDR="203.0.113.10")
    second = api.post(url, payload, format="json", REMOTE_ADDR="203.0.113.10")

    assert first.status_code == 200
    assert second.status_code == 200
    payment = Payment.objects.get(reference=initiated.json()["payment"]["reference"])
    assert payment.status == Payment.Status.SUCCEEDED
    assert PaymentWebhookEvent.objects.count() == 1
    assert booking_status(reference) == BookingStatus.PENDING_CONFIRMATION


def test_legacy_card_webhook_cannot_settle_a_payment(api, booking_payload):
    """The retired unsigned callback path is gone and never confirms money."""

    reference = _create_booking(api, booking_payload)
    initiated = _initiate(api, reference, method="card", email="amina@example.com")
    assert initiated.status_code == 201, initiated.content
    payment_reference = initiated.json()["payment"]["reference"]

    response = api.post(
        "/api/v1/payments/webhooks/card/",
        {
            "event_id": "evt-legacy-card",
            "reference": initiated.json()["payment"]["provider_reference"],
            "status": "succeeded",
        },
        format="json",
        HTTP_X_CALLBACK_SECRET="any-secret",
    )

    assert response.status_code == 410, response.content
    assert "retired" in response.json()["detail"].lower()
    assert Payment.objects.get(reference=payment_reference).status == Payment.Status.PENDING
    assert PaymentWebhookEvent.objects.count() == 0
    assert booking_status(reference) == BookingStatus.PENDING_PAYMENT


def test_payment_received_after_booking_expired_reinstates_when_inventory_is_free(
    api, booking_payload
):
    reference = _create_booking(api, booking_payload)
    initiated = _initiate(api, reference, method="card", email="amina@example.com")
    payment_reference = initiated.json()["payment"]["reference"]

    booking = Booking.objects.get(reference=reference)
    transition_booking(booking, BookingStatus.EXPIRED, reason="Test expiry")

    response = api.post(
        f"/api/v1/payments/{payment_reference}/sandbox-complete/",
        {"success": True},
        format="json",
    )

    assert response.status_code == 200, response.content
    booking.refresh_from_db()
    assert booking.status == BookingStatus.PENDING_CONFIRMATION
    payment = Payment.objects.get(reference=payment_reference)
    assert payment.status == Payment.Status.SUCCEEDED
    assert payment.requires_review is False


def test_payment_received_after_expiry_is_refunded_when_inventory_is_full(
    api, booking_payload, single_room_type
):
    booking_payload = {
        **booking_payload,
        "quote": {
            **booking_payload["quote"],
            "room_type": single_room_type.slug,
        },
    }
    reference = _create_booking(api, booking_payload)
    initiated = _initiate(api, reference, method="card", email="amina@example.com")
    payment_reference = initiated.json()["payment"]["reference"]

    booking = Booking.objects.get(reference=reference)
    transition_booking(booking, BookingStatus.EXPIRED, reason="Test expiry")

    second_payload = {
        **booking_payload,
        "first_name": "Second",
        "email": "second@example.com",
        "phone": "254799999999",
    }
    second_reference = _create_booking(api, second_payload)
    second = Booking.objects.get(reference=second_reference)
    transition_booking(second, BookingStatus.PENDING_PAYMENT)
    transition_booking(second, BookingStatus.PENDING_CONFIRMATION)

    response = api.post(
        f"/api/v1/payments/{payment_reference}/sandbox-complete/",
        {"success": True},
        format="json",
    )

    assert response.status_code == 200, response.content
    booking.refresh_from_db()
    payment = Payment.objects.get(reference=payment_reference)
    assert booking.status == BookingStatus.EXPIRED
    assert payment.status == Payment.Status.SUCCEEDED
    assert payment.requires_review is True
    assert "inventory" in payment.review_reason
    assert Refund.objects.filter(payment=payment).exists()


def test_successful_payment_can_complete_a_still_held_booking(api, booking_payload):
    reference = _create_booking(api, booking_payload)
    booking = Booking.objects.get(reference=reference)
    assert booking.status == BookingStatus.HELD

    payment = Payment.objects.create(
        reference="PAY-HELD01",
        purpose=Payment.Purpose.ROOM_BOOKING,
        booking=booking,
        amount=booking.total,
        currency=booking.currency,
        provider=Payment.Provider.CARD,
        status=Payment.Status.INITIATED,
    )

    complete_payment(payment=payment, success=True, provider_reference="CARD-HELD01")

    booking.refresh_from_db()
    assert booking.status == BookingStatus.PENDING_CONFIRMATION
    payment.refresh_from_db()
    assert payment.status == Payment.Status.SUCCEEDED
    assert payment.requires_review is False


def booking_status(reference: str) -> str:
    return Booking.objects.get(reference=reference).status


def test_mpesa_callback_with_wrong_amount_cannot_complete_payment(api, booking_payload):
    reference = _create_booking(api, booking_payload)
    initiated = _initiate(
        api,
        reference,
        method="mpesa",
        phone="0712345678",
        email="amina@example.com",
    )
    checkout_id = initiated.json()["payment"]["checkout_request_id"]
    expected = _payment_amount(initiated)

    response = api.post(
        "/api/v1/payments/webhooks/mpesa/",
        _mpesa_payload(checkout_id, amount=expected - 1),
        format="json",
    )

    assert response.status_code == 200
    payment = Payment.objects.get(reference=initiated.json()["payment"]["reference"])
    assert payment.status == Payment.Status.PENDING
    assert booking_status(reference) == BookingStatus.PENDING_PAYMENT
    event = PaymentWebhookEvent.objects.get()
    assert event.processed is True
    assert "does not match" in event.error


def test_mpesa_success_callback_without_amount_is_rejected(api, booking_payload):
    reference = _create_booking(api, booking_payload)
    initiated = _initiate(
        api,
        reference,
        method="mpesa",
        phone="0712345678",
        email="amina@example.com",
    )
    checkout_id = initiated.json()["payment"]["checkout_request_id"]
    payload = _mpesa_payload(checkout_id, amount=_payment_amount(initiated))
    payload["Body"]["stkCallback"]["CallbackMetadata"]["Item"] = [
        {"Name": "MpesaReceiptNumber", "Value": "TEST123456"}
    ]

    response = api.post(
        "/api/v1/payments/webhooks/mpesa/", payload, format="json"
    )

    assert response.status_code == 200
    payment = Payment.objects.get(reference=initiated.json()["payment"]["reference"])
    assert payment.status == Payment.Status.PENDING
    assert "did not include the paid amount" in PaymentWebhookEvent.objects.get().error


def test_mpesa_malformed_callback_is_rejected(api):
    for payload in ({}, {"Body": {}}, {"Body": {"stkCallback": {}}}, []):
        response = api.post(
            "/api/v1/payments/webhooks/mpesa/", payload, format="json"
        )
        assert response.status_code == 400, payload


def test_sandbox_completion_is_impossible_without_both_flags(
    api, booking_payload, settings
):
    reference = _create_booking(api, booking_payload)
    initiated = _initiate(api, reference, method="card", email="amina@example.com")
    payment_reference = initiated.json()["payment"]["reference"]

    settings.PAYMENTS_SANDBOX = False
    assert (
        api.post(
            f"/api/v1/payments/{payment_reference}/sandbox-complete/",
            {"success": True},
            format="json",
        ).status_code
        == 404
    )

    settings.PAYMENTS_SANDBOX = True
    settings.PAYMENT_SIMULATION_ALLOWED = False
    assert (
        api.post(
            f"/api/v1/payments/{payment_reference}/sandbox-complete/",
            {"success": True},
            format="json",
        ).status_code
        == 404
    )
    assert Payment.objects.get(reference=payment_reference).status != Payment.Status.SUCCEEDED
