"""C2B validation/confirmation API tests.

These exercise the public Daraja URLs with a shared secret, IP allow-list and
server-side amount/payer checks. Safaricom callbacks are never signed, so every
test treats the HTTP payload as untrusted.
"""

from __future__ import annotations

import uuid
from decimal import Decimal

import pytest

from apps.payments.models import Payment, PaymentEvent, PaymentWebhookEvent, Refund
from apps.payments.sanitize import mask_phone

pytestmark = pytest.mark.django_db

VALIDATION_URL = "/api/v1/payments/webhooks/mpesa/c2b/validation/"
CONFIRMATION_URL = "/api/v1/payments/webhooks/mpesa/c2b/confirmation/"


def _payment(**overrides) -> Payment:
    defaults = {
        "reference": f"PAY-{uuid.uuid4().hex[:8].upper()}",
        "purpose": Payment.Purpose.ROOM_BOOKING,
        "amount": Decimal("1000.00"),
        "currency": "KES",
        "provider": Payment.Provider.MPESA,
        "status": Payment.Status.PENDING,
        "phone": mask_phone("254712345678"),
    }
    defaults.update(overrides)
    return Payment.objects.create(**defaults)


def _payload(
    payment: Payment | None,
    *,
    amount="1000.00",
    transaction_id="TRANSACTION-1",
    phone="0712 345 678",
    shortcode="174379",
) -> dict:
    return {
        "TransID": transaction_id,
        "BillRefNumber": payment.reference if payment else "PAY-UNKNOWN",
        "TransAmount": amount,
        "MSISDN": phone,
        "BusinessShortCode": shortcode,
    }


def _enable_c2b(settings) -> None:
    settings.MPESA_C2B_ENABLED = True
    settings.MPESA_SHORTCODE = "174379"
    settings.MPESA_CALLBACK_SECRET = ""
    settings.MPESA_ALLOWED_IPS = []


def _security_events(payment):
    return PaymentEvent.objects.filter(
        payment=payment, event_type=PaymentEvent.EventType.SECURITY_EVENT
    )


def test_c2b_validation_accepts_a_normalised_phone_and_exact_amount(api, settings):
    _enable_c2b(settings)
    payment = _payment()

    response = api.post(VALIDATION_URL, _payload(payment), format="json")

    assert response.status_code == 200
    assert response.json() == {"ResultCode": 0, "ResultDesc": "Accepted"}
    event = PaymentWebhookEvent.objects.get()
    assert event.processed is True
    assert event.error == ""
    assert event.provider == "mpesa_c2b_validation"


def test_c2b_confirmation_settles_and_is_idempotent(api, settings):
    _enable_c2b(settings)
    payment = _payment()
    body = _payload(payment, transaction_id="TRANSACTION-C2B")

    first = api.post(CONFIRMATION_URL, body, format="json")
    second = api.post(CONFIRMATION_URL, body, format="json")

    assert first.status_code == 200
    assert second.status_code == 200
    assert PaymentWebhookEvent.objects.filter(provider="mpesa_c2b").count() == 1
    payment.refresh_from_db()
    assert payment.status == Payment.Status.SUCCEEDED
    assert payment.provider_reference == "TRANSACTION-C2B"
    assert payment.paid_at is not None
    assert PaymentEvent.objects.filter(
        payment=payment, reason__contains="C2B payment TRANSACTION-C2B confirmed"
    ).exists()


def test_c2b_amount_mismatch_is_rejected_and_flagged(api, settings):
    _enable_c2b(settings)
    payment = _payment()
    body = _payload(payment, amount="500.00", transaction_id="TRANSACTION-PARTIAL")

    validation = api.post(VALIDATION_URL, body, format="json")
    confirmation = api.post(CONFIRMATION_URL, body, format="json")

    assert validation.json() == {"ResultCode": 1, "ResultDesc": "Rejected"}
    assert confirmation.status_code == 200
    payment.refresh_from_db()
    assert payment.status == Payment.Status.PENDING
    assert payment.requires_review is True
    refund = Refund.objects.get(payment=payment)
    assert refund.amount == Decimal("500.00")
    assert refund.status == Refund.Status.PENDING
    assert _security_events(payment).filter(
        reason__contains="partial_payment"
    ).exists()


def test_c2b_payer_phone_mismatch_never_confirms(api, settings):
    _enable_c2b(settings)
    payment = _payment()
    body = _payload(payment, phone="0700 000 000", transaction_id="TRANSACTION-PHONE")

    validation = api.post(VALIDATION_URL, body, format="json")
    api.post(CONFIRMATION_URL, body, format="json")

    assert validation.json()["ResultCode"] == 1
    payment.refresh_from_db()
    assert payment.status == Payment.Status.PENDING
    assert payment.requires_review is True
    assert _security_events(payment).exists()


def test_c2b_unknown_account_is_rejected_without_a_payment(api, settings):
    _enable_c2b(settings)

    validation = api.post(VALIDATION_URL, _payload(None), format="json")
    confirmation = api.post(CONFIRMATION_URL, _payload(None), format="json")

    assert validation.json()["ResultCode"] == 1
    assert confirmation.status_code == 200
    assert Payment.objects.count() == 0
    assert PaymentWebhookEvent.objects.filter(
        error__contains="does not match"
    ).count() == 2
    assert PaymentEvent.objects.filter(
        event_type=PaymentEvent.EventType.SECURITY_EVENT,
        reason__contains="unknown_c2b_account",
    ).exists()


def test_c2b_late_payment_is_flagged_and_refunded(api, settings):
    _enable_c2b(settings)
    payment = _payment(status=Payment.Status.EXPIRED)
    body = _payload(payment, transaction_id="TRANSACTION-LATE")

    validation = api.post(VALIDATION_URL, body, format="json")
    api.post(CONFIRMATION_URL, body, format="json")

    assert validation.json()["ResultCode"] == 1
    payment.refresh_from_db()
    assert payment.status == Payment.Status.EXPIRED
    assert payment.requires_review is True
    assert "no longer payable" in payment.review_reason
    assert Refund.objects.filter(payment=payment, amount=Decimal("1000.00")).exists()
    assert _security_events(payment).filter(
        reason__contains="late_c2b_payment"
    ).exists()


def test_c2b_duplicate_transaction_on_another_payment_is_flagged(api, settings):
    _enable_c2b(settings)
    _payment(status=Payment.Status.SUCCEEDED, provider_reference="TRANSACTION-DUP")
    payment = _payment()
    body = _payload(payment, transaction_id="TRANSACTION-DUP")

    api.post(CONFIRMATION_URL, body, format="json")

    payment.refresh_from_db()
    assert payment.status == Payment.Status.PENDING
    assert payment.requires_review is True
    assert "already belongs to another payment" in payment.review_reason
    assert Refund.objects.count() == 0
    assert _security_events(payment).filter(
        reason__contains="duplicate_provider_reference"
    ).exists()


def test_c2b_shortcode_mismatch_is_rejected(api, settings):
    _enable_c2b(settings)
    payment = _payment()
    body = _payload(payment, shortcode="99999", transaction_id="TRANSACTION-SHORT")

    validation = api.post(VALIDATION_URL, body, format="json")
    api.post(CONFIRMATION_URL, body, format="json")

    assert validation.json()["ResultCode"] == 1
    assert PaymentWebhookEvent.objects.filter(
        error__contains="shortcode does not match"
    ).count() == 2
    payment.refresh_from_db()
    assert payment.status == Payment.Status.PENDING


def test_c2b_callbacks_are_rejected_when_disabled(api, settings):
    settings.MPESA_C2B_ENABLED = False
    settings.MPESA_SHORTCODE = "174379"
    payment = _payment()
    body = _payload(payment, transaction_id="TRANSACTION-DISABLED")

    validation = api.post(VALIDATION_URL, body, format="json")
    confirmation = api.post(CONFIRMATION_URL, body, format="json")

    assert validation.json()["ResultCode"] == 1
    assert confirmation.status_code == 200
    payment.refresh_from_db()
    assert payment.status == Payment.Status.PENDING
    assert PaymentWebhookEvent.objects.filter(
        error__contains="not enabled"
    ).count() == 2


def test_c2b_validation_requires_a_secret_when_configured(api, settings):
    _enable_c2b(settings)
    settings.MPESA_CALLBACK_SECRET = "expected-secret"
    payment = _payment()
    body = _payload(payment, transaction_id="TRANSACTION-SECRET")

    denied = api.post(
        VALIDATION_URL, body, format="json", HTTP_X_CALLBACK_SECRET="wrong"
    )
    accepted = api.post(
        VALIDATION_URL, body, format="json", HTTP_X_CALLBACK_SECRET="expected-secret"
    )
    leaked = api.post(
        f"{VALIDATION_URL}?secret=expected-secret", body, format="json"
    )

    assert denied.status_code == 403
    assert accepted.status_code == 200
    assert leaked.status_code == 403
    assert PaymentWebhookEvent.objects.count() == 1


def test_c2b_confirmation_requires_an_allowed_source_ip(api, settings):
    _enable_c2b(settings)
    settings.MPESA_ALLOWED_IPS = ["203.0.113.10"]
    payment = _payment()
    body = _payload(payment, transaction_id="TRANSACTION-IP")

    denied = api.post(
        CONFIRMATION_URL, body, format="json", REMOTE_ADDR="203.0.113.11"
    )
    accepted = api.post(
        CONFIRMATION_URL, body, format="json", REMOTE_ADDR="203.0.113.10"
    )

    assert denied.status_code == 403
    assert accepted.status_code == 200
    payment.refresh_from_db()
    assert payment.status == Payment.Status.SUCCEEDED
    assert PaymentWebhookEvent.objects.count() == 1


def test_malformed_c2b_payload_is_logged_and_never_settles(api, settings):
    _enable_c2b(settings)

    validation = api.post(VALIDATION_URL, [], format="json")
    confirmation = api.post(CONFIRMATION_URL, [], format="json")

    assert validation.json() == {"ResultCode": 1, "ResultDesc": "Rejected"}
    assert confirmation.json() == {"ResultCode": 0, "ResultDesc": "Accepted"}
    assert Payment.objects.count() == 0
    assert PaymentEvent.objects.filter(
        event_type=PaymentEvent.EventType.SECURITY_EVENT,
        reason__contains="invalid_c2b_payload",
    ).count() == 2
