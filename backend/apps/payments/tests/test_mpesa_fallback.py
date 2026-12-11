"""Behavioural tests for the STK Query fallback job and its django-q2 schedule."""

from __future__ import annotations

import uuid
from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.common.management.commands.setup_schedules import SCHEDULES
from apps.payments.mpesa import query_stale_mpesa_payments
from apps.payments.models import Payment, PaymentEvent, Refund
from apps.payments.providers.base import ProviderResult
from apps.payments.sanitize import mask_phone

pytestmark = pytest.mark.django_db


class _FakeProvider:
    def __init__(self, result=None, error=None):
        self.result = result
        self.error = error
        self.calls = []

    def query_status(self, *, payment):
        self.calls.append(payment.pk)
        if self.error:
            raise self.error
        return self.result


def _payment(**overrides) -> Payment:
    defaults = {
        "reference": f"PAY-{uuid.uuid4().hex[:8].upper()}",
        "purpose": Payment.Purpose.ROOM_BOOKING,
        "amount": Decimal("1000.00"),
        "currency": "KES",
        "provider": Payment.Provider.MPESA,
        "status": Payment.Status.PENDING,
        "checkout_request_id": f"CHECKOUT-{uuid.uuid4().hex[:6]}",
        "phone": mask_phone("254712345678"),
    }
    defaults.update(overrides)
    return Payment.objects.create(**defaults)


def _make_stale(payment: Payment, minutes: int = 10) -> Payment:
    Payment.objects.filter(pk=payment.pk).update(
        updated_at=timezone.now() - timedelta(minutes=minutes)
    )
    payment.refresh_from_db()
    return payment


def _use_provider(monkeypatch, provider: _FakeProvider) -> None:
    monkeypatch.setattr(
        "apps.payments.mpesa.get_provider", lambda _method: provider
    )


def test_expiry_schedule_is_registered_every_minute():
    assert any(
        item["name"] == "expire-stale-holds"
        and item["func"] == "apps.bookings.services.bookings.expire_stale_holds"
        and item["schedule_type"] == "I"
        and item["minutes"] == 1
        for item in SCHEDULES
    )


def test_stk_query_schedule_is_registered_in_django_q2():
    assert any(
        item["func"] == "apps.payments.mpesa.query_stale_mpesa_payments"
        and item["schedule_type"] == "I"
        and item["minutes"] == 2
        for item in SCHEDULES
    )


def test_query_job_is_a_no_op_when_mpesa_is_disabled(settings, monkeypatch):
    settings.PAYMENTS_MPESA_ENABLED = False
    provider = _FakeProvider()
    _use_provider(monkeypatch, provider)

    counts = query_stale_mpesa_payments()

    assert counts == {
        "queried": 0,
        "succeeded": 0,
        "failed": 0,
        "pending": 0,
        "errors": 0,
    }
    assert provider.calls == []


def test_query_job_confirms_a_matching_stale_payment(monkeypatch):
    payment = _make_stale(_payment())
    provider = _FakeProvider(
        ProviderResult(
            ok=True,
            status="succeeded",
            provider_reference="RECEIPT-1",
            amount="1000.00",
            phone="254712345678",
            raw_response={"ResultCode": "0"},
        )
    )
    _use_provider(monkeypatch, provider)

    counts = query_stale_mpesa_payments(now=timezone.now())

    assert counts["queried"] == 1
    assert counts["succeeded"] == 1
    payment.refresh_from_db()
    assert payment.status == Payment.Status.SUCCEEDED
    assert payment.provider_reference == "RECEIPT-1"
    assert payment.query_attempts == 1
    assert payment.last_queried_at is not None
    assert provider.calls == [payment.pk]
    assert PaymentEvent.objects.filter(
        payment=payment, reason__contains="STK query confirmed RECEIPT-1"
    ).exists()


def test_query_job_flags_and_refunds_an_amount_mismatch(monkeypatch):
    payment = _make_stale(_payment())
    provider = _FakeProvider(
        ProviderResult(
            ok=True,
            status="succeeded",
            provider_reference="RECEIPT-MISMATCH",
            amount="500.00",
            phone="254712345678",
            raw_response={"ResultCode": "0"},
        )
    )
    _use_provider(monkeypatch, provider)

    counts = query_stale_mpesa_payments(now=timezone.now())

    assert counts["errors"] == 1
    payment.refresh_from_db()
    assert payment.status == Payment.Status.PENDING
    assert payment.requires_review is True
    refund = Refund.objects.get(payment=payment)
    assert refund.amount == Decimal("500.00")
    assert refund.status == Refund.Status.PENDING
    assert PaymentEvent.objects.filter(
        payment=payment, reason__contains="stk_query_mismatch"
    ).exists()


def test_query_job_flags_a_receipt_already_used_by_another_payment(monkeypatch):
    _payment(status=Payment.Status.SUCCEEDED, provider_reference="RECEIPT-USED")
    payment = _make_stale(_payment())
    provider = _FakeProvider(
        ProviderResult(
            ok=True,
            status="succeeded",
            provider_reference="RECEIPT-USED",
            amount="1000.00",
            phone="254712345678",
        )
    )
    _use_provider(monkeypatch, provider)

    counts = query_stale_mpesa_payments(now=timezone.now())

    assert counts["errors"] == 1
    payment.refresh_from_db()
    assert payment.status == Payment.Status.PENDING
    assert payment.requires_review is True
    assert "already belongs to another payment" in payment.review_reason
    assert Refund.objects.count() == 0
    assert PaymentEvent.objects.filter(
        payment=payment, reason__contains="duplicate_provider_reference"
    ).exists()


def test_query_job_marks_a_failed_stk_result(monkeypatch):
    payment = _make_stale(_payment())
    provider = _FakeProvider(
        ProviderResult(
            ok=False,
            status="failed",
            failure_code="1032",
            failure_message="The payment was cancelled on your phone.",
        )
    )
    _use_provider(monkeypatch, provider)

    counts = query_stale_mpesa_payments(now=timezone.now())

    assert counts["failed"] == 1
    payment.refresh_from_db()
    assert payment.status == Payment.Status.FAILED
    assert payment.failure_code == "1032"


def test_query_job_records_pending_and_inconclusive_results(monkeypatch):
    pending = _make_stale(_payment())
    inconclusive = _make_stale(_payment())
    payments = [pending, inconclusive]
    provider = _FakeProvider()
    provider.result = None

    def query_status(*, payment):
        provider.calls.append(payment.pk)
        if payment.pk == pending.pk:
            return ProviderResult(ok=True, status="pending", message="Still processing")
        return ProviderResult(
            ok=False, status="error", failure_message="No authoritative result"
        )

    monkeypatch.setattr(provider, "query_status", query_status)
    _use_provider(monkeypatch, provider)

    counts = query_stale_mpesa_payments(now=timezone.now())

    assert counts["pending"] == 1
    assert counts["errors"] == 1
    assert sorted(provider.calls) == sorted(item.pk for item in payments)
    events = PaymentEvent.objects.filter(payment__in=payments)
    assert sum(1 for event in events if event.metadata.get("source") == "stk_query") == 2


def test_provider_outage_reserves_the_attempt_but_does_not_fail_payment(monkeypatch):
    payment = _make_stale(_payment())
    provider = _FakeProvider(error=RuntimeError("Daraja down"))
    _use_provider(monkeypatch, provider)

    counts = query_stale_mpesa_payments(now=timezone.now())

    assert counts["errors"] == 1
    payment.refresh_from_db()
    assert payment.status == Payment.Status.PENDING
    assert payment.query_attempts == 1
    assert payment.last_queried_at is not None
    assert PaymentEvent.objects.filter(
        payment=payment, reason__contains="RuntimeError"
    ).exists()


def test_query_job_stops_after_the_configured_attempt_limit(settings, monkeypatch):
    settings.MPESA_QUERY_MAX_ATTEMPTS = 3
    payment = _make_stale(_payment(query_attempts=3))
    provider = _FakeProvider()
    _use_provider(monkeypatch, provider)

    counts = query_stale_mpesa_payments(now=timezone.now())

    assert counts["queried"] == 0
    assert provider.calls == []
    payment.refresh_from_db()
    assert payment.status == Payment.Status.PENDING
