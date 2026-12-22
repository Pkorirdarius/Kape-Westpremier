"""Fail-fast checks for production payment configuration.

Keeping these checks in a small pure module means they can be unit tested
without reloading Django settings, while ``config.settings.prod`` still refuses
to start the application when any of them fails.
"""

from __future__ import annotations

from collections.abc import Iterable

from django.core.exceptions import ImproperlyConfigured


def enforce_production_payment_settings(
    *,
    payments_sandbox: bool,
    payment_simulation_allowed: bool,
    mpesa_simulate: bool,
    card_gateway: str,
    card_callback_secret: str,
    payments_card_enabled: bool = False,
    mpesa_callback_secret: str = "",
    mpesa_allowed_ips: Iterable[str] = (),
    card_base_url: str = "",
    card_consumer_key: str = "",
    card_consumer_secret: str = "",
    card_ipn_id: str = "",
    card_refunds_via_api: bool = False,
    card_ipn_signature_required: bool = False,
) -> None:
    """Raise ``ImproperlyConfigured`` when production could simulate payments."""

    if payments_sandbox:
        raise ImproperlyConfigured(
            "PAYMENTS_SANDBOX must be false in production; sandbox completion "
            "would let anyone mark a booking as paid."
        )
    if payment_simulation_allowed:
        raise ImproperlyConfigured(
            "PAYMENT_SIMULATION_ALLOWED must be false in production."
        )
    if mpesa_simulate:
        raise ImproperlyConfigured(
            "MPESA_SIMULATE must be false in production; configure Daraja "
            "credentials instead."
        )

    gateway = card_gateway.strip().lower()
    if gateway not in {"stub", "pesapal"}:
        raise ImproperlyConfigured(
            "CARD_GATEWAY must be 'stub' or 'pesapal' in production."
        )

    if card_ipn_signature_required and gateway != "stub" and not card_callback_secret.strip():
        raise ImproperlyConfigured(
            "CARD_CALLBACK_SECRET is required when CARD_IPN_SIGNATURE_REQUIRED is true."
        )

    if payments_card_enabled and gateway == "stub":
        raise ImproperlyConfigured(
            "Card payments are enabled but CARD_GATEWAY is 'stub'. Configure a "
            "real hosted-checkout gateway (for example pesapal) or set "
            "PAYMENTS_CARD_ENABLED=false before starting production."
        )

    if payments_card_enabled and gateway != "stub":
        missing = [
            name
            for name, value in (
                ("CARD_BASE_URL", card_base_url),
                ("CARD_CONSUMER_KEY", card_consumer_key),
                ("CARD_CONSUMER_SECRET", card_consumer_secret),
                ("CARD_IPN_ID", card_ipn_id),
            )
            if not str(value or "").strip()
        ]
        if missing:
            raise ImproperlyConfigured(
                "Card payments are enabled but the gateway is not configured: "
                + ", ".join(missing)
                + " must be supplied by the environment."
            )
    if card_refunds_via_api and gateway == "stub":
        raise ImproperlyConfigured(
            "CARD_REFUNDS_VIA_API requires a real CARD_GATEWAY; the stub cannot "
            "move money. Leave the refund in the finance queue instead."
        )

    # Safaricom Daraja does not sign STK/C2B callbacks and cannot send a custom
    # auth header. Production therefore requires the documented Safaricom source
    # IP allow-list and a trusted-proxy count (NUM_PROXIES) so the real client IP
    # is read from the right side of X-Forwarded-For. A shared secret is optional
    # extra protection for a trusted internal relay only.
    if not tuple(mpesa_allowed_ips):
        raise ImproperlyConfigured(
            "Set MPESA_ALLOWED_IPS in production (comma-separated Safaricom "
            "callback IPs from the current Daraja docs, confirmed at launch). "
            "Daraja cannot send X-Callback-Secret, so the IP allow-list is the "
            "required callback-source control."
        )
