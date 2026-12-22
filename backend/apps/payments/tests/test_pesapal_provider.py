"""Pesapal-shaped adapter tests with every gateway call mocked.

No test in this module may reach the network. The adapter's endpoints and field
names are isolated in `apps.payments.providers.pesapal`, so these tests also act
as the contract for swapping in another hosted card gateway.
"""

from __future__ import annotations

import hashlib
import hmac
import json
from decimal import Decimal

import pytest
import requests
from django.conf import settings
from django.core.management import call_command
from django.core.management.base import CommandError

from apps.payments.models import Payment
from apps.payments.providers import pesapal as pesapal_module
from apps.payments.providers.base import PaymentProviderError
from apps.payments.providers.card import StubCardProvider
from apps.payments.providers.pesapal import (
    IPN_REGISTER_PATH,
    REFUND_PATH,
    SUBMIT_ORDER_PATH,
    TOKEN_PATH,
    TRANSACTION_STATUS_PATH,
    PesapalProvider,
)
from apps.payments.providers.registry import (
    get_configured_provider,
    get_provider,
)

pytestmark = pytest.mark.django_db


@pytest.fixture
def gateway_settings(settings):
    settings.CARD_GATEWAY = "pesapal"
    settings.CARD_BASE_URL = "https://gateway.example.test"
    settings.CARD_CONSUMER_KEY = "consumer-key"
    settings.CARD_CONSUMER_SECRET = "consumer-secret"
    settings.CARD_CALLBACK_SECRET = "signing-secret"
    settings.CARD_CALLBACK_URL = "https://api.example.test/payments/webhooks/card/ipn/"
    settings.CARD_IPN_ID = "registered-ipn-id"
    settings.CARD_REFUNDS_VIA_API = False
    settings.PAYMENT_SIMULATION_ALLOWED = False
    settings.PAYMENTS_SANDBOX = False
    return settings


def _card_payment():
    return Payment(
        reference="PAY-CARD01",
        purpose=Payment.Purpose.ROOM_BOOKING,
        amount=Decimal("14500.00"),
        currency="KES",
        provider=Payment.Provider.CARD,
        status=Payment.Status.PENDING,
        provider_reference="TRACK-123",
        checkout_request_id="TRACK-123",
    )


def _response(status_code: int, body: dict):
    payload = json.dumps(body).encode("utf-8")
    return type("Response", (), {
        "status_code": status_code,
        "content": payload,
        "json": lambda self: body,
    })()


def _mock_requests(monkeypatch, responder):
    calls = []

    def _request(method, url, **kwargs):
        calls.append((method, url, kwargs))
        return responder(method, url, kwargs)

    monkeypatch.setattr(pesapal_module.requests, "request", _request)
    return calls


def _token_responder(monkeypatch, extra):
    def _respond(method, url, kwargs):
        if url.endswith(TOKEN_PATH):
            return _response(200, {"Token": "bearer-token"})
        return extra(method, url, kwargs)

    return _mock_requests(monkeypatch, _respond)


def test_registry_keeps_stub_default_and_selects_pesapal_explicitly(
    gateway_settings, settings
):
    settings.CARD_GATEWAY = "stub"
    assert isinstance(get_provider(Payment.Provider.CARD), StubCardProvider)

    settings.CARD_GATEWAY = "PESAPAL"
    assert isinstance(get_configured_provider(Payment.Provider.CARD), PesapalProvider)
    assert isinstance(get_provider(Payment.Provider.CARD), PesapalProvider)


def test_hosted_checkout_sends_only_server_amount_and_no_card_fields(
    gateway_settings, monkeypatch
):
    captured = {}

    def _respond(method, url, kwargs):
        assert url.startswith(gateway_settings.CARD_BASE_URL)
        assert kwargs["headers"]["Authorization"] == "Bearer bearer-token"
        captured.update(kwargs["json"])
        return _response(
            200,
            {
                "OrderTrackingId": "TRACK-123",
                "RedirectUrl": "https://gateway.example.test/hosted/123",
            },
        )

    _token_responder(monkeypatch, _respond)
    payment = _card_payment()

    result = PesapalProvider().initiate(payment=payment, phone="0712345678")

    assert result.ok is True
    assert result.status == "pending"
    assert result.redirect_url == "https://gateway.example.test/hosted/123"
    assert result.provider_reference == "TRACK-123"
    assert captured["amount"] == 14500
    assert captured["currency"] == "KES"
    assert captured["id"] == str(payment.public_id)
    assert captured["billing_address"]["phone_number"] == "0712345678"
    forbidden = ("card_number", "cvv", "expiry", "pan", "cardNumber")
    assert not any(key in json.dumps(captured).lower() for key in forbidden)


def test_missing_hosted_redirect_does_not_report_a_successful_checkout(
    gateway_settings, monkeypatch
):
    def _respond(_method, _url, _kwargs):
        return _response(200, {"OrderTrackingId": "TRACK-123"})

    _token_responder(monkeypatch, _respond)
    result = PesapalProvider().initiate(payment=_card_payment())

    assert result.ok is False
    assert result.status == "failed"
    assert result.failure_code == "malformed_response"


@pytest.mark.parametrize(
    "body,expected_status",
    [
        (
            {
                "payment_status_code": 1,
                "OrderTrackingId": "TRACK-123",
                "OrderMerchantReference": "PAY-CARD01",
                "amount": "14500.00",
                "currency": "KES",
            },
            "succeeded",
        ),
        ({"payment_status_code": 2}, "failed"),
        ({"payment_status_code": 7}, "error"),
        ({"payment_status_code": 0}, "pending"),
    ],
)
def test_status_query_maps_gateway_codes_conservatively(
    gateway_settings, monkeypatch, body, expected_status
):
    def _respond(method, url, kwargs):
        assert url.endswith(TRANSACTION_STATUS_PATH)
        assert kwargs["params"] == {"orderTrackingId": "TRACK-123"}
        return _response(200, body)

    _token_responder(monkeypatch, _respond)
    result = PesapalProvider().query_status(payment=_card_payment())

    assert result.status == expected_status
    if expected_status == "error":
        assert result.ok is False
    if expected_status == "succeeded":
        assert result.amount == "14500.00"
        assert result.currency == "KES"


def test_status_query_timeout_is_an_outcome_not_a_success(
    gateway_settings, monkeypatch
):
    def _raise(_method, _url, _kwargs):
        raise requests.Timeout("gateway timed out")

    _token_responder(monkeypatch, _raise)
    result = PesapalProvider().query_status(payment=_card_payment())

    assert result.ok is False
    assert result.status == "error"
    assert result.failure_code == "network"


def test_ipn_signature_is_verified_over_the_exact_body(gateway_settings):
    body = b'{"NotificationId":"abc","OrderTrackingId":"TRACK-123"}'
    digest = hmac.new(
        gateway_settings.CARD_CALLBACK_SECRET.encode(), body, hashlib.sha256
    ).hexdigest()
    provider = PesapalProvider()

    assert provider.verify_signature(
        payload=json.loads(body),
        headers={"X-Pesapal-Signature": digest},
        secret=gateway_settings.CARD_CALLBACK_SECRET,
        body=body,
    )
    assert not provider.verify_signature(
        payload=json.loads(body),
        headers={"X-Pesapal-Signature": digest},
        secret=gateway_settings.CARD_CALLBACK_SECRET,
        body=body + b" ",
    )
    assert not provider.verify_signature(
        payload={}, headers={}, secret=gateway_settings.CARD_CALLBACK_SECRET, body=body
    )


def test_ipn_registration_uses_a_plain_url_and_returns_the_id(
    gateway_settings, monkeypatch
):
    captured = {}

    def _respond(method, url, kwargs):
        captured["url"] = url
        captured["json"] = kwargs["json"]
        return _response(200, {"IpnId": "ipn-999"})

    calls = _token_responder(monkeypatch, _respond)

    ipn_id = PesapalProvider().register_ipn_url()

    assert ipn_id == "ipn-999"
    assert captured["url"].endswith(IPN_REGISTER_PATH)
    assert captured["json"]["url"] == "https://api.example.test/payments/webhooks/card/ipn"
    assert "signing-secret" not in captured["json"]["url"]
    assert len(calls) == 2  # token + registration


def test_configured_requests_use_relative_paths_and_timeouts(
    gateway_settings, monkeypatch
):
    captured = []

    def _respond(_method, _url, kwargs):
        captured.append(kwargs)
        return _response(500, {"message": "down"})

    _token_responder(monkeypatch, _respond)
    with pytest.raises(PaymentProviderError) as exc:
        PesapalProvider()._request("GET", "/api/anything")

    assert str(exc.value) == "500"
    assert all(call["timeout"] == pesapal_module.REQUEST_TIMEOUT for call in captured)


def test_api_refunds_are_opt_in_and_outages_keep_the_manual_queue(
    gateway_settings, monkeypatch
):
    provider = PesapalProvider()
    payment = _card_payment()

    manual = provider.refund(payment=payment, amount="5000", reason="Guest cancelled")
    assert manual.status == "manual"

    gateway_settings.CARD_REFUNDS_VIA_API = True
    calls = []

    def _respond(method, url, kwargs):
        if url.endswith(TOKEN_PATH):
            return _response(200, {"Token": "bearer-token"})
        calls.append(kwargs["json"])
        assert url.endswith(REFUND_PATH)
        return _response(200, {"status": "completed", "refund_id": "REFUND-1"})

    _mock_requests(monkeypatch, _respond)

    result = provider.refund(payment=payment, amount="5000", reason="Guest cancelled")
    assert result.ok is True
    assert result.status == "succeeded"
    assert result.provider_reference == "REFUND-1"
    assert calls[0]["amount"] == 5000
    assert calls[0]["currency"] == "KES"

    def _raise(_method, _url, _kwargs):
        raise requests.Timeout("gateway timed out")

    _mock_requests(monkeypatch, _raise)
    outage = provider.refund(payment=payment, amount="5000", reason="Guest cancelled")
    assert outage.status == "manual"  # finance keeps the refund record
    assert settings.CARD_REFUNDS_VIA_API is True


def test_submit_order_paths_are_isolated_in_one_module(gateway_settings):
    assert SUBMIT_ORDER_PATH.startswith("/api/")
    assert REFUND_PATH.startswith("/api/")
    assert "http" not in " ".join(
        (
            TOKEN_PATH,
            IPN_REGISTER_PATH,
            SUBMIT_ORDER_PATH,
            TRANSACTION_STATUS_PATH,
            REFUND_PATH,
        )
    )


def test_register_ipn_command_prints_the_id_without_the_secret(
    gateway_settings, monkeypatch, capsys
):
    monkeypatch.setattr(PesapalProvider, "register_ipn_url", lambda self: "ipn-abc")

    call_command("register_card_ipn")

    output = capsys.readouterr().out
    assert "CARD_IPN_ID=ipn-abc" in output
    assert gateway_settings.CARD_CALLBACK_SECRET not in output


def test_register_ipn_command_refuses_stub_and_missing_secret(
    gateway_settings, settings
):
    settings.CARD_GATEWAY = "stub"
    with pytest.raises(CommandError, match="CARD_GATEWAY=pesapal"):
        call_command("register_card_ipn")

    settings.CARD_GATEWAY = "pesapal"
    settings.CARD_CALLBACK_SECRET = ""
    with pytest.raises(CommandError, match="CARD_CALLBACK_SECRET"):
        call_command("register_card_ipn")
