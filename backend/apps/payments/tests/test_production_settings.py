from __future__ import annotations

import pytest
from django.core.exceptions import ImproperlyConfigured

from apps.payments.production import enforce_production_payment_settings


def _valid(**overrides):
    values = {
        "payments_sandbox": False,
        "payment_simulation_allowed": False,
        "mpesa_simulate": False,
        "card_gateway": "stub",
        "card_callback_secret": "",
        "payments_card_enabled": False,
        "mpesa_callback_secret": "",
        "mpesa_allowed_ips": ("196.201.214.200",),
        "card_base_url": "https://gateway.example",
        "card_consumer_key": "key",
        "card_consumer_secret": "secret",
        "card_ipn_id": "ipn-id",
        "card_refunds_via_api": False,
        "card_ipn_signature_required": False,
    }
    values.update(overrides)
    return values


def test_valid_production_payment_settings_pass():
    enforce_production_payment_settings(**_valid())
    enforce_production_payment_settings(
        **_valid(
            card_gateway="pesapal",
            card_callback_secret="",
            payments_card_enabled=True,
            card_ipn_signature_required=False,
        )
    )
    enforce_production_payment_settings(
        **_valid(mpesa_callback_secret="relay-only-secret", mpesa_allowed_ips=("196.201.214.200",))
    )


@pytest.mark.parametrize(
    "overrides",
    [
        {"payments_sandbox": True},
        {"payment_simulation_allowed": True},
        {"mpesa_simulate": True},
        {
            "card_gateway": "pesapal",
            "card_callback_secret": "",
            "card_ipn_signature_required": True,
            "payments_card_enabled": True,
        },
        {
            "card_gateway": "PESAPAL",
            "card_callback_secret": "   ",
            "card_ipn_signature_required": True,
            "payments_card_enabled": True,
        },
        {"card_gateway": "stub", "payments_card_enabled": True},
        {"card_gateway": "pesapal", "card_ipn_id": "", "payments_card_enabled": True},
        {"card_gateway": "stub", "card_refunds_via_api": True},
        {"mpesa_allowed_ips": ()},
    ],
)
def test_unsafe_production_payment_settings_refuse_to_start(overrides):
    with pytest.raises(ImproperlyConfigured):
        enforce_production_payment_settings(**_valid(**overrides))


def test_card_enabled_with_stub_gateway_refuses_to_start():
    with pytest.raises(ImproperlyConfigured) as excinfo:
        enforce_production_payment_settings(
            **_valid(card_gateway="stub", payments_card_enabled=True)
        )
    assert "Card payments are enabled" in str(excinfo.value)
    assert "CARD_GATEWAY is 'stub'" in str(excinfo.value)


def test_mpesa_callbacks_need_an_ip_allowlist():
    with pytest.raises(ImproperlyConfigured) as excinfo:
        enforce_production_payment_settings(
            **_valid(mpesa_callback_secret="relay-secret", mpesa_allowed_ips=())
        )
    message = str(excinfo.value)
    assert "MPESA_ALLOWED_IPS" in message
    assert "Daraja" in message


def test_card_signature_secret_only_required_when_signature_required():
    with pytest.raises(ImproperlyConfigured) as excinfo:
        enforce_production_payment_settings(
            **_valid(
                card_gateway="pesapal",
                payments_card_enabled=True,
                card_ipn_signature_required=True,
                card_callback_secret="",
            )
        )
    assert "CARD_CALLBACK_SECRET" in str(excinfo.value)
