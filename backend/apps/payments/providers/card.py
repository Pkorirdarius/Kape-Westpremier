from __future__ import annotations

from django.conf import settings

from apps.payments.signatures import verify_hmac_signature

from ..banking import bank_transfer_disabled_reason, get_bank_config
from .base import BaseProvider, ProviderResult


STUB_SIGNATURE_HEADERS = ("X-Callback-Signature", "X-Signature")


class StubCardProvider(BaseProvider):
    """Gateway-agnostic card adapter placeholder.

    The production adapter (Pesapal/Flutterwave/DPO) must implement the same
    contract. The stub never asks for or stores card details; it returns a
    sandbox marker so the development UI can complete the payment explicitly.
    """

    code = "card"
    label = "Card"

    def initiate(self, *, payment, phone: str = "") -> ProviderResult:
        if settings.CARD_GATEWAY != "stub" and not settings.CARD_CONSUMER_KEY:
            return ProviderResult(
                ok=False,
                status="failed",
                failure_code="not_configured",
                failure_message="Card payments are not configured yet.",
            )
        return ProviderResult(
            ok=True,
            status="pending",
            provider_reference=f"CARD-{payment.reference}",
            message=(
                "Card gateway sandbox. In production this returns the hosted "
                "payment page URL."
            ),
            sandbox=True,
        )

    def query_status(self, *, payment) -> ProviderResult:
        """Sandbox status query: a stub never confirms money on its own."""

        return ProviderResult(
            ok=True,
            status="pending",
            provider_reference=payment.provider_reference,
            message="Sandbox card payment is still pending.",
            sandbox=True,
        )

    @staticmethod
    def verify_signature(
        *, payload: dict, headers: dict, secret: str = "", body: bytes = b""
    ) -> bool:
        """Local-only signature check for hosted-checkout tests and demos."""

        return verify_hmac_signature(
            payload=payload,
            headers=headers,
            secret=secret,
            body=body,
            header_names=STUB_SIGNATURE_HEADERS,
        )


class BankTransferProvider(BaseProvider):
    code = "bank_transfer"
    label = "Bank transfer"

    def initiate(self, *, payment, phone: str = "") -> ProviderResult:
        reason = bank_transfer_disabled_reason()
        if reason:
            return ProviderResult(
                ok=False,
                status="failed",
                failure_code="not_configured",
                failure_message=reason,
            )
        return ProviderResult(
            ok=True,
            status="pending",
            provider_reference=f"BANK-{payment.reference}",
            message="Use the bank details below and your booking reference as the payment narration.",
        )

    def instructions(self) -> dict:
        config = get_bank_config()
        if not config.configured:
            return {}
        return config.as_dict()
