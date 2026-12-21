"""Hosted-card checkout tests: signed IPN, verification and return states.

Every gateway call is mocked here. These tests deliberately assert that the IPN
body is only a trigger: amount, currency and order reference always come from a
server-side status query before a payment may settle.
"""

from __future__ import annotations

import hashlib
import hmac
import json
from datetime import timedelta

import pytest
import requests
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import UserRole
from apps.bookings.models import Booking, BookingStatus
from apps.bookings.state import transition_booking
from apps.payments.card import query_stale_card_payments
from apps.payments.models import Payment, PaymentEvent, PaymentWebhookEvent, Refund
from apps.payments.providers.base import ProviderResult

pytestmark = pytest.mark.django_db

SECRET = "ipn-signing-secret"


def _create_payment(api: APIClient, booking_payload):
    booking_response = api.post("/api/v1/bookings/", booking_payload, format="json")
    assert booking_response.status_code == 201, booking_response.content
    reference = booking_response.json()["booking"]["reference"]
    initiated = api.post(
        f"/api/v1/payments/bookings/{reference}/",
        {"method": "card", "email": "amina@example.com"},
        format="json",
    )
    assert initiated.status_code == 201, initiated.content
    payment = Payment.objects.get(reference=initiated.json()["payment"]["reference"])
    return reference, payment


def _signed_ipn(
    api: APIClient,
    payload: dict,
    *,
    secret: str = SECRET,
    signature: str | None = None,
):
    """Post an IPN to the plain URL; auth comes only from the body HMAC."""

    body = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    if signature is None:
        signature = hmac.new(secret.encode(), body.encode(), hashlib.sha256).hexdigest()
    headers = {"HTTP_X_CALLBACK_SIGNATURE": signature} if signature else {}
    url = "/api/v1/payments/webhooks/card/ipn/"
    return api.post(url, data=body, content_type="application/json", **headers)


def _ipn_body(payment: Payment, **overrides) -> dict:
    body = {
        "NotificationId": "notification-1",
        "OrderNotificationType": "IPN_SUCCESS",
        "OrderTrackingId": payment.provider_reference or "TRACK-1",
        "OrderMerchantReference": str(payment.public_id),
        "Amount": str(payment.amount),
        "Currency": "KES",
    }
    body.update(overrides)
    return body


def _success_result(payment: Payment, **overrides) -> ProviderResult:
    values = {
        "ok": True,
        "status": "succeeded",
        "provider_reference": payment.provider_reference or "TRACK-1",
        "merchant_request_id": str(payment.public_id),
        "amount": str(payment.amount),
        "currency": "KES",
        "raw_response": {"OrderTrackingId": payment.provider_reference},
    }
    values.update(overrides)
    return ProviderResult(**values)


def _mock_status(monkeypatch, result_factory):
    """Replace only the status query; no requests library call is made."""

    calls = []

    class FakeProvider:
        def query_status(self, *, payment):
            calls.append(payment.pk)
            return result_factory(payment)

    monkeypatch.setattr(
        "apps.payments.card.get_provider", lambda _method: FakeProvider()
    )
    return calls


def _security_events(payment: Payment | None = None, contains: str = ""):
    queryset = PaymentEvent.objects.filter(
        event_type=PaymentEvent.EventType.SECURITY_EVENT
    )
    if payment is not None:
        queryset = queryset.filter(payment=payment)
    if contains:
        queryset = queryset.filter(reason__contains=contains)
    return queryset


def _status_request(api: APIClient, payment: Payment, **data):
    return api.post(
        f"/api/v1/payments/card/{payment.public_id}/return/", data, format="json"
    )


def test_signed_ipn_settles_once_from_verified_status(
    api, booking_payload, settings, monkeypatch
):
    settings.CARD_CALLBACK_SECRET = SECRET
    reference, payment = _create_payment(api, booking_payload)
    calls = _mock_status(monkeypatch, lambda item: _success_result(item))

    first = _signed_ipn(api, _ipn_body(payment))
    second = _signed_ipn(api, _ipn_body(payment))

    assert first.status_code == 200, first.content
    assert second.status_code == 200, second.content
    assert first.json() == {"status": "accepted"}
    payment.refresh_from_db()
    assert payment.status == Payment.Status.SUCCEEDED
    assert payment.provider_reference == _ipn_body(payment)["OrderTrackingId"]
    assert len(calls) == 1  # duplicate IPNs are de-duplicated before re-querying
    assert PaymentWebhookEvent.objects.filter(provider="card_ipn").count() == 1
    assert PaymentWebhookEvent.objects.get().processed is True
    assert Booking.objects.filter(
        reference=reference, status=BookingStatus.PENDING_CONFIRMATION
    ).exists()


def test_signed_ipn_needs_no_url_or_custom_secret_header(
    api, booking_payload, settings, monkeypatch
):
    settings.CARD_CALLBACK_SECRET = SECRET
    _reference, payment = _create_payment(api, booking_payload)
    _mock_status(monkeypatch, lambda item: _success_result(item))

    response = _signed_ipn(
        api, _ipn_body(payment, NotificationId="notification-header")
    )

    assert response.status_code == 200
    payment.refresh_from_db()
    assert payment.status == Payment.Status.SUCCEEDED


def test_ipn_secret_in_url_is_ignored(api, booking_payload, settings, monkeypatch):
    """URL secrets are never used; IPN is an untrusted trigger when HMAC is off."""
    settings.CARD_CALLBACK_SECRET = SECRET
    settings.CARD_IPN_SIGNATURE_REQUIRED = False
    _reference, payment = _create_payment(api, booking_payload)
    calls = _mock_status(monkeypatch, lambda item: _success_result(item))
    body = json.dumps(_ipn_body(payment), sort_keys=True, separators=(",", ":"))

    response = api.post(
        f"/api/v1/payments/webhooks/card/ipn/?secret={SECRET}",
        data=body,
        content_type="application/json",
    )

    assert response.status_code == 200
    assert response.json() == {"status": "accepted"}
    # No signature was required; the IPN acted as a trigger and settlement came
    # only from the server-side status query.
    assert len(calls) == 1
    payment.refresh_from_db()
    assert payment.status == Payment.Status.SUCCEEDED


@pytest.mark.parametrize(
    "overrides",
    [
        {"signature": "deadbeef"},
        {"signature": ""},  # no signature header at all
    ],
)
def test_unsigned_or_wrongly_signed_ipn_is_ignored_when_signature_required(
    api, booking_payload, settings, monkeypatch, overrides
):
    settings.CARD_CALLBACK_SECRET = SECRET
    settings.CARD_IPN_SIGNATURE_REQUIRED = True
    _reference, payment = _create_payment(api, booking_payload)
    calls = _mock_status(monkeypatch, lambda item: _success_result(item))

    response = _signed_ipn(api, _ipn_body(payment), **overrides)

    assert response.status_code == 200
    assert response.json() == {"status": "accepted"}  # no oracle for attackers
    assert calls == []
    assert PaymentWebhookEvent.objects.count() == 0
    payment.refresh_from_db()
    assert payment.status == Payment.Status.PENDING
    assert _security_events(contains="invalid_card_ipn_signature").exists()


def test_ipn_body_claim_never_settles_without_gateway_confirmation(
    api, booking_payload, settings, monkeypatch
):
    settings.CARD_CALLBACK_SECRET = SECRET
    _reference, payment = _create_payment(api, booking_payload)
    _mock_status(
        monkeypatch,
        lambda item: ProviderResult(
            ok=True,
            status="pending",
            provider_reference=item.provider_reference,
            message="Still processing",
        ),
    )

    response = _signed_ipn(
        api, _ipn_body(payment, OrderNotificationType="IPN_SUCCESS")
    )

    assert response.status_code == 200
    payment.refresh_from_db()
    assert payment.status == Payment.Status.PENDING
    assert payment.paid_at is None
    assert PaymentWebhookEvent.objects.get().processed is True


@pytest.mark.parametrize(
    "result_overrides,expected",
    [
        ({"amount": "999999"}, "does not match"),
        ({"currency": "USD"}, "currency is not KES"),
        ({"merchant_request_id": "OTHER-ORDER"}, "order reference does not match"),
    ],
)
def test_ipn_mismatch_is_flagged_and_refunded(
    api, booking_payload, settings, monkeypatch, result_overrides, expected
):
    settings.CARD_CALLBACK_SECRET = SECRET
    _reference, payment = _create_payment(api, booking_payload)
    _mock_status(
        monkeypatch, lambda item: _success_result(item, **result_overrides)
    )

    response = _signed_ipn(api, _ipn_body(payment))

    assert response.status_code == 200
    payment.refresh_from_db()
    assert payment.status == Payment.Status.PENDING
    assert payment.requires_review is True
    assert expected in payment.review_reason
    assert Refund.objects.filter(payment=payment, status=Refund.Status.PENDING).exists()
    assert expected in PaymentWebhookEvent.objects.get().error
    assert _security_events(payment, contains="card_status_mismatch").exists()


def test_card_ipn_logs_do_not_leak_signature_or_secret(
    api, booking_payload, settings, monkeypatch, caplog
):
    settings.CARD_CALLBACK_SECRET = SECRET
    settings.CARD_IPN_SIGNATURE_REQUIRED = True
    caplog.set_level("INFO")
    _reference, payment = _create_payment(api, booking_payload)
    calls = _mock_status(monkeypatch, lambda item: _success_result(item))

    denied = _signed_ipn(api, _ipn_body(payment), signature="deadbeef")
    accepted = _signed_ipn(api, _ipn_body(payment, NotificationId="notification-log"))

    assert denied.status_code == 200
    assert accepted.status_code == 200
    assert len(calls) == 1
    logs = caplog.text
    assert SECRET not in logs
    assert "deadbeef" not in logs
    assert "X-Pesapal-Signature" not in logs

def test_unknown_ipn_order_is_logged_without_touching_a_payment(
    api, booking_payload, settings, monkeypatch
):
    settings.CARD_CALLBACK_SECRET = SECRET
    _reference, payment = _create_payment(api, booking_payload)
    calls = _mock_status(monkeypatch, lambda item: _success_result(item))
    body = _ipn_body(
        payment,
        NotificationId="notification-unknown",
        OrderTrackingId="TRACK-UNKNOWN",
        OrderMerchantReference="NOT-A-PAYMENT",
    )

    response = _signed_ipn(api, body)

    assert response.status_code == 200, response.content
    assert calls == []
    payment.refresh_from_db()
    assert payment.status == Payment.Status.PENDING
    event = PaymentWebhookEvent.objects.get()
    assert "does not match a payment" in event.error
    assert _security_events(contains="unknown_card_ipn_order").exists()


def test_late_card_payment_goes_to_review_with_a_refund(
    api, booking_payload, settings, monkeypatch
):
    settings.CARD_CALLBACK_SECRET = SECRET
    reference, payment = _create_payment(api, booking_payload)
    booking = Booking.objects.get(reference=reference)
    transition_booking(booking, BookingStatus.EXPIRED, reason="Testing late money")
    _mock_status(monkeypatch, lambda item: _success_result(item))

    response = _signed_ipn(api, _ipn_body(payment))

    assert response.status_code == 200
    payment.refresh_from_db()
    assert payment.status == Payment.Status.SUCCEEDED
    assert payment.requires_review is True
    assert "no longer payable" in payment.review_reason
    assert Refund.objects.filter(payment=payment).exists()
    booking.refresh_from_db()
    assert booking.status == BookingStatus.EXPIRED


def test_provider_outage_keeps_payment_pending_and_flags_it(
    api, booking_payload, settings, monkeypatch
):
    settings.CARD_CALLBACK_SECRET = SECRET
    _reference, payment = _create_payment(api, booking_payload)

    def _outage(_payment):
        raise requests.Timeout("gateway timed out")

    _mock_status(monkeypatch, _outage)

    response = _signed_ipn(api, _ipn_body(payment))

    assert response.status_code == 200
    payment.refresh_from_db()
    assert payment.status == Payment.Status.PENDING
    assert payment.failure_code == ""
    assert payment.requires_review is True
    assert "unavailable" in payment.review_reason
    assert "unavailable" in PaymentWebhookEvent.objects.get().error
    assert _security_events(payment, contains="card_status_unavailable").exists()


def test_unexpected_provider_status_never_settles_a_payment(
    api, booking_payload, settings, monkeypatch
):
    settings.CARD_CALLBACK_SECRET = SECRET
    _reference, payment = _create_payment(api, booking_payload)
    _mock_status(
        monkeypatch,
        lambda item: ProviderResult(
            ok=False,
            status="unexpected",
            failure_code="unexpected_status",
            provider_reference=item.provider_reference,
        ),
    )

    response = _signed_ipn(api, _ipn_body(payment))

    assert response.status_code == 200
    payment.refresh_from_db()
    assert payment.status == Payment.Status.PENDING
    assert payment.requires_review is True
    assert "unavailable" in payment.review_reason


def test_return_endpoint_verifies_guest_contact_and_exposes_only_status(
    api, booking_payload, monkeypatch
):
    _reference, payment = _create_payment(api, booking_payload)
    calls = _mock_status(
        monkeypatch,
        lambda item: ProviderResult(
            ok=True, status="pending", provider_reference=item.provider_reference
        ),
    )

    denied = _status_request(
        api, payment, reference=_reference, email="someone-else@example.com"
    )
    assert denied.status_code == 404
    assert calls == []

    allowed = _status_request(
        api, payment, reference=_reference, email="amina@example.com"
    )
    assert allowed.status_code == 200, allowed.content
    body = allowed.json()
    assert body["public_id"] == str(payment.public_id)
    assert body["status"] == Payment.Status.PENDING
    assert body["currency"] == "KES"
    assert body["requires_review"] is False
    assert set(body) == {
        "public_id",
        "status",
        "status_display",
        "provider",
        "amount",
        "currency",
        "requires_review",
        "message",
    }
    assert payment.reference not in json.dumps(body)
    assert "TEST-" not in json.dumps(body)
    assert len(calls) == 1


def test_return_endpoint_rejects_honeypot_without_querying_the_gateway(
    api, booking_payload, monkeypatch
):
    _reference, payment = _create_payment(api, booking_payload)
    calls = _mock_status(monkeypatch, lambda item: _success_result(item))

    response = _status_request(
        api,
        payment,
        reference=_reference,
        email="amina@example.com",
        website="a-bot",
    )

    assert response.status_code == 404
    assert calls == []


def test_staff_roles_are_checked_unchanged(api, booking_payload, monkeypatch):
    _reference, payment = _create_payment(api, booking_payload)
    _mock_status(
        monkeypatch,
        lambda item: ProviderResult(
            ok=True, status="pending", provider_reference=item.provider_reference
        ),
    )
    User = get_user_model()

    marketing = User.objects.create_user(
        username="marketing", password="pw", role=UserRole.MARKETING
    )
    api.force_authenticate(user=marketing)
    denied = _status_request(api, payment, email="staff@example.com")
    assert denied.status_code == 404, denied.content

    front_desk = User.objects.create_user(
        username="desk", password="pw", role=UserRole.FRONT_DESK
    )
    api.force_authenticate(user=front_desk)
    allowed = _status_request(api, payment, email="staff@example.com")
    assert allowed.status_code == 200


def test_return_endpoint_can_report_refunded_and_review_states(
    api, booking_payload, monkeypatch
):
    _reference, payment = _create_payment(api, booking_payload)
    _mock_status(
        monkeypatch,
        lambda item: ProviderResult(
            ok=True, status="pending", provider_reference=item.provider_reference
        ),
    )
    Payment.objects.filter(pk=payment.pk).update(
        status=Payment.Status.PARTIALLY_REFUNDED, requires_review=True
    )

    response = _status_request(
        api, payment, reference=_reference, email="amina@example.com"
    )

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == Payment.Status.PARTIALLY_REFUNDED
    assert body["requires_review"] is True
    assert "team has been notified" in body["message"]


def test_fallback_job_confirms_a_stuck_payment_without_flagging_it(
    api, booking_payload, settings, monkeypatch
):
    _reference, payment = _create_payment(api, booking_payload)
    Payment.objects.filter(pk=payment.pk).update(
        updated_at=timezone.now() - timedelta(minutes=10),
        query_attempts=settings.CARD_QUERY_MAX_ATTEMPTS - 1,
    )
    calls = _mock_status(monkeypatch, lambda item: _success_result(item))

    counts = query_stale_card_payments(limit=10)

    assert counts["queried"] == 1
    assert counts["succeeded"] == 1
    assert len(calls) == 1
    payment.refresh_from_db()
    assert payment.status == Payment.Status.SUCCEEDED
    assert payment.query_attempts == settings.CARD_QUERY_MAX_ATTEMPTS
    assert payment.last_queried_at is not None
    assert not _security_events(payment, contains="card_query_limit").exists()


def test_fallback_job_exhaustion_flags_pending_payment_for_review(
    api, booking_payload, settings, monkeypatch
):
    _reference, payment = _create_payment(api, booking_payload)
    Payment.objects.filter(pk=payment.pk).update(
        updated_at=timezone.now() - timedelta(minutes=10),
        query_attempts=settings.CARD_QUERY_MAX_ATTEMPTS - 1,
    )
    _mock_status(
        monkeypatch,
        lambda item: ProviderResult(
            ok=True, status="pending", provider_reference=item.provider_reference
        ),
    )

    counts = query_stale_card_payments(limit=10)

    assert counts["queried"] == 1
    assert counts["pending"] == 1
    payment.refresh_from_db()
    assert payment.status == Payment.Status.PENDING
    assert payment.requires_review is True
    assert _security_events(payment, contains="card_query_limit").exists()


def test_fallback_job_does_not_fail_payment_on_an_outage(
    api, booking_payload, settings, monkeypatch
):
    _reference, payment = _create_payment(api, booking_payload)
    Payment.objects.filter(pk=payment.pk).update(
        updated_at=timezone.now() - timedelta(minutes=10)
    )

    def _outage(_payment):
        raise requests.Timeout("gateway timed out")

    _mock_status(monkeypatch, _outage)
    counts = query_stale_card_payments(limit=10)

    assert counts["queried"] == 1
    assert counts["errors"] == 1
    payment.refresh_from_db()
    assert payment.status == Payment.Status.PENDING
    assert payment.failure_code == ""
    assert payment.requires_review is True
    assert payment.query_attempts == 1
