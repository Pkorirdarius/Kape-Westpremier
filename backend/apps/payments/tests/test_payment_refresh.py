"""Front-desk "check status now" endpoint.

The front desk can re-ask a provider whether money arrived, but only the
provider adapters may settle a payment. Bank transfers stay a manual desk
confirmation against the bank statement.
"""

from __future__ import annotations

import uuid
from decimal import Decimal

import pytest

from apps.accounts.models import UserRole
from apps.common.models import AuditLog
from apps.payments.models import Payment

pytestmark = pytest.mark.django_db


def _payment(**overrides) -> Payment:
    defaults = {
        "reference": f"PAY-{uuid.uuid4().hex[:8].upper()}",
        "purpose": Payment.Purpose.ROOM_BOOKING,
        "amount": Decimal("1500.00"),
        "currency": "KES",
        "provider": Payment.Provider.MPESA,
        "status": Payment.Status.PENDING,
    }
    defaults.update(overrides)
    return Payment.objects.create(**defaults)


def _front_desk(api, django_user_model, username="frontdesk", role=UserRole.FRONT_DESK):
    staff = django_user_model.objects.create_user(
        username=username, password="pass12345", role=role, is_staff=True
    )
    api.force_login(staff)
    return staff


def test_refresh_requires_a_front_desk_role(api, django_user_model):
    payment = _payment()
    _front_desk(api, django_user_model, username="marketing", role=UserRole.MARKETING)
    res = api.post(f"/api/v1/staff/payments/{payment.reference}/refresh/")
    assert res.status_code == 403


def test_refresh_reports_final_payment_without_querying(api, django_user_model, monkeypatch):
    payment = _payment(status=Payment.Status.SUCCEEDED)
    _front_desk(api, django_user_model)

    def _must_not_query(*args, **kwargs):
        raise AssertionError("final payments must not be re-queried")

    monkeypatch.setattr(
        "apps.payments.mpesa.query_stale_mpesa_payments", _must_not_query
    )

    res = api.post(f"/api/v1/staff/payments/{payment.reference}/refresh/")
    assert res.status_code == 200
    assert res.data["outcome"] == "final"
    assert res.data["changed"] is False
    assert res.data["status"] == Payment.Status.SUCCEEDED
    assert AuditLog.objects.filter(action="payments.staff_refresh").exists()


def test_refresh_bank_transfer_stays_manual(api, django_user_model):
    payment = _payment(provider=Payment.Provider.BANK_TRANSFER)
    _front_desk(api, django_user_model)

    res = api.post(f"/api/v1/staff/payments/{payment.reference}/refresh/")
    assert res.status_code == 200
    assert res.data["outcome"] == "manual"
    assert res.data["changed"] is False
    assert "bank transfer queue" in res.data["message"].lower()

    payment.refresh_from_db()
    assert payment.status == Payment.Status.PENDING


def test_refresh_mpesa_settles_from_provider_query(api, django_user_model, monkeypatch):
    payment = _payment()
    _front_desk(api, django_user_model)

    def fake_query(*, payment=None, **kwargs):
        Payment.objects.filter(pk=payment.pk).update(
            status=Payment.Status.SUCCEEDED, provider_reference="QK123"
        )
        return {"queried": 1, "succeeded": 1, "failed": 0, "pending": 0, "errors": 0}

    monkeypatch.setattr(
        "apps.payments.mpesa.query_stale_mpesa_payments", fake_query
    )

    res = api.post(f"/api/v1/staff/payments/{payment.reference}/refresh/")
    assert res.status_code == 200
    assert res.data["outcome"] == "queried"
    assert res.data["changed"] is True
    assert res.data["status"] == Payment.Status.SUCCEEDED


def test_refresh_card_uses_verification(api, django_user_model, monkeypatch):
    payment = _payment(provider=Payment.Provider.CARD)
    _front_desk(api, django_user_model, username="cashier", role=UserRole.CASHIER)

    calls = {}

    def fake_verify(payment, *, source):
        calls["source"] = source
        return {"outcome": "pending", "reason": "Gateway still processing."}

    monkeypatch.setattr("apps.payments.card.verify_card_payment", fake_verify)

    res = api.post(f"/api/v1/staff/payments/{payment.reference}/refresh/")
    assert res.status_code == 200
    assert calls["source"] == "staff"
    assert res.data["outcome"] == "pending"
    assert res.data["changed"] is False
    assert res.data["message"] == "Gateway still processing."


def test_refresh_unknown_reference_is_404(api, django_user_model):
    _front_desk(api, django_user_model)
    res = api.post("/api/v1/staff/payments/PAY-NOPE/refresh/")
    assert res.status_code == 404
