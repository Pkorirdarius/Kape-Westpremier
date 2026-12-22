"""Provider selection and feature flags.

Booking/gym code asks this module for a provider. Providers themselves never
touch booking state, and no caller outside `payments` imports a provider class.
"""

from __future__ import annotations

from django.conf import settings

from apps.payments.models import Payment

from .base import BaseProvider
from .card import BankTransferProvider, StubCardProvider
from .mpesa import MpesaDarajaProvider
from .pesapal import PesapalProvider

PROVIDERS: dict[str, type[BaseProvider]] = {
    Payment.Provider.MPESA: MpesaDarajaProvider,
    Payment.Provider.CARD: StubCardProvider,
    Payment.Provider.BANK_TRANSFER: BankTransferProvider,
}

FEATURE_FLAGS = {
    Payment.Provider.MPESA: "PAYMENTS_MPESA_ENABLED",
    Payment.Provider.CARD: "PAYMENTS_CARD_ENABLED",
    Payment.Provider.BANK_TRANSFER: "PAYMENTS_BANK_ENABLED",
}


class ProviderDisabled(ValueError):
    pass


def is_enabled(method: str) -> bool:
    flag = FEATURE_FLAGS.get(method)
    if flag is None:
        return False
    if not bool(getattr(settings, flag, False)):
        return False
    if method == Payment.Provider.BANK_TRANSFER:
        from apps.payments.banking import bank_transfer_available

        return bank_transfer_available()
    return True


def get_configured_provider(method: str) -> BaseProvider:
    """Return the adapter selected by environment, ignoring feature flags."""

    if method == Payment.Provider.CARD:
        gateway = getattr(settings, "CARD_GATEWAY", "stub").lower()
        if gateway == "stub":
            return StubCardProvider()
        if gateway == "pesapal":
            return PesapalProvider()
        raise ProviderDisabled("Card gateway is not supported.")
    provider_cls = PROVIDERS.get(method)
    if provider_cls is None:
        raise ProviderDisabled("Choose M-Pesa, card or bank transfer.")
    return provider_cls()


def get_provider(method: str) -> BaseProvider:
    """Return the configured adapter for an enabled payment method."""
    provider = get_configured_provider(method)
    if not is_enabled(method):
        raise ProviderDisabled("That payment method is not enabled.")
    return provider
