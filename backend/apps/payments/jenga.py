"""Equity Jenga payment API stub.

Phase 4 adds only an interface and a disabled stub. No real Jenga API calls are
made. Enablement requires credentials, signed request implementation, and
end-to-end reconciliation tests in a later phase.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass
class JengaConfig:
    enabled: bool = False
    merchant_code: str = ""
    consumer_secret: str = ""
    api_key: str = ""
    base_url: str = ""


class JengaPaymentClient:
    def __init__(self, config: JengaConfig):
        self.config = config

    def is_enabled(self) -> bool:
        return bool(self.config.enabled and self.config.merchant_code and self.config.api_key)

    def verify_payment(self, *, reference: str) -> dict:
        raise NotImplementedError(
            "Equity Jenga verification is not enabled. Configure Jenga and implement "
            "signed verification before using this client."
        )
