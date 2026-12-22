"""Pesapal v3-shaped hosted card checkout adapter.

This is the only module that knows gateway paths and response field names.
Nothing here accepts, stores or logs a card number, CVV or expiry date: the
guest enters those on the gateway's hosted page. Every amount and currency sent
to or read back from the gateway comes from the server's ``Payment`` row, and
the domain service re-checks them before it is allowed to settle anything.

All endpoints are relative paths combined with ``CARD_BASE_URL`` from the
environment. There are no live URLs or credentials in this file.
"""

from __future__ import annotations

import logging

import requests
from django.conf import settings

from apps.payments.sanitize import scrub_text
from apps.payments.signatures import verify_hmac_signature

from .base import BaseProvider, PaymentProviderError, ProviderResult, RefundResult

logger = logging.getLogger(__name__)

# Gateway conventions, kept in one place so another provider can be swapped in.
TOKEN_PATH = "/api/Auth/RequestToken"
IPN_REGISTER_PATH = "/api/URLRegistration/registerURL"
SUBMIT_ORDER_PATH = "/api/Transactions/SubmitOrderRequest"
TRANSACTION_STATUS_PATH = "/api/Transactions/GetTransactionStatus"
REFUND_PATH = "/api/Transactions/RefundRequest"
SIGNATURE_HEADERS = ("X-Pesapal-Signature", "X-Callback-Signature")

TOKEN_FIELD = "Token"
IPN_ID_FIELD = "IpnId"
TRACKING_FIELD = "OrderTrackingId"
REDIRECT_FIELD = "RedirectUrl"
MERCHANT_REFERENCE_FIELD = "OrderMerchantReference"
STATUS_CODE_FIELD = "payment_status_code"
STATUS_DESCRIPTION_FIELD = "payment_status_description"
AMOUNT_FIELD = "amount"
CURRENCY_FIELD = "currency"

# Pesapal v3 payment status codes. Unknown non-zero codes are never treated as
# success; the caller leaves the payment pending for staff review.
SUCCESS_CODES = frozenset({1, "1"})
FAILED_CODES = frozenset({2, 3, "2", "3"})

REQUEST_TIMEOUT = 15


def _field(body: dict, *names: str, default=""):
    """Read the first present field name; gateways vary their casing."""

    for name in names:
        if name in body and body[name] not in (None, ""):
            return body[name]
    return default


class PesapalProvider(BaseProvider):
    """Hosted redirect flow behind the existing provider interface."""

    code = "card"
    label = "Card"

    def _configured(self) -> bool:
        return bool(
            settings.CARD_BASE_URL
            and settings.CARD_CONSUMER_KEY
            and settings.CARD_CONSUMER_SECRET
            and settings.CARD_IPN_ID
            and settings.CARD_CALLBACK_SECRET
        )

    def _request(self, method: str, path: str, **kwargs) -> dict:
        """Perform one authenticated JSON call and map transport errors."""

        try:
            response = requests.request(
                method,
                f"{settings.CARD_BASE_URL.rstrip('/')}{path}",
                timeout=REQUEST_TIMEOUT,
                **kwargs,
            )
        except requests.RequestException as exc:
            logger.warning("Card gateway request failed: %s", type(exc).__name__)
            raise PaymentProviderError("network") from exc
        body = response.json() if response.content else {}
        if not isinstance(body, dict):
            raise PaymentProviderError("malformed_response")
        if response.status_code >= 400:
            error = PaymentProviderError(str(response.status_code))
            error.provider_body = body
            raise error
        return body

    def _token(self) -> str:
        body = self._request(
            "POST",
            TOKEN_PATH,
            json={
                "ConsumerKey": settings.CARD_CONSUMER_KEY,
                "ConsumerSecret": settings.CARD_CONSUMER_SECRET,
            },
        )
        token = _field(body, TOKEN_FIELD, "access_token")
        if not token:
            raise PaymentProviderError("missing_token")
        return str(token)

    def _bearer(self) -> dict:
        return {"Authorization": f"Bearer {self._token()}"}

    def register_ipn_url(self) -> str:
        """Register the IPN URL once and return the id to store in CARD_IPN_ID."""

        if not (
            settings.CARD_BASE_URL
            and settings.CARD_CONSUMER_KEY
            and settings.CARD_CONSUMER_SECRET
            and settings.CARD_CALLBACK_SECRET
        ):
            raise PaymentProviderError("Card gateway is not configured.")
        url = settings.CARD_CALLBACK_URL.rstrip("/")
        body = self._request(
            "POST",
            IPN_REGISTER_PATH,
            json={
                # Never put the signing secret in the registered URL: proxies
                # and gateway logs record it. The IPN HMAC authenticates us.
                "url": url,
                "ipnNotificationType": 0,
            },
            headers=self._bearer(),
        )
        ipn_id = _field(body, IPN_ID_FIELD, "ipn_id")
        if not ipn_id:
            raise PaymentProviderError("The gateway did not return an IPN id.")
        return str(ipn_id)

    def initiate(self, *, payment, phone: str = "") -> ProviderResult:
        if settings.PAYMENTS_SANDBOX and settings.PAYMENT_SIMULATION_ALLOWED:
            # Explicit dev-only simulation; production refuses to start with
            # either flag on. No gateway call and no card data is involved.
            tracking_id = f"SIM-CARD-{payment.reference}"
            return ProviderResult(
                ok=True,
                status="pending",
                provider_reference=tracking_id,
                checkout_request_id=tracking_id,
                merchant_request_id=str(payment.public_id),
                message="Card gateway sandbox. Complete it from the waiting screen.",
                raw_request={"simulated": True, "amount": int(payment.amount)},
                raw_response={"OrderTrackingId": tracking_id},
                sandbox=True,
            )
        if not self._configured():
            return ProviderResult(
                ok=False,
                status="failed",
                failure_code="not_configured",
                failure_message="Card payments are not configured yet.",
            )

        # The UUID is the merchant reference. It is unguessable and never
        # reveals the booking's short reference, room number or inventory.
        merchant_reference = str(payment.public_id)
        amount = int(payment.amount)  # whole KES, from the Payment row
        payload = {
            "id": merchant_reference,
            "reference": payment.reference,
            "amount": amount,
            "currency": payment.currency,
            "description": f"{payment.get_purpose_display()} {payment.reference}"[:100],
            "callback_url": settings.CARD_CALLBACK_URL,
            "notification_id": settings.CARD_IPN_ID,
            "billing_address": {
                "email": getattr(payment.booking, "email", "") if payment.booking_id else "",
                "phone_number": phone or "",
            },
        }
        try:
            body = self._request(
                "POST",
                SUBMIT_ORDER_PATH,
                json=payload,
                headers=self._bearer(),
            )
        except PaymentProviderError as exc:
            code = str(exc)
            if code == "network":
                return ProviderResult(
                    ok=False,
                    status="error",
                    failure_code="network",
                    failure_message="Could not reach the card gateway. Please try again.",
                    raw_request=payload,
                )
            return ProviderResult(
                ok=False,
                status="failed",
                failure_code=code,
                failure_message="The card gateway rejected the request.",
                raw_request=payload,
            )

        tracking_id = str(_field(body, TRACKING_FIELD, default=""))
        redirect_url = str(_field(body, REDIRECT_FIELD, default=""))
        if not tracking_id or not redirect_url:
            return ProviderResult(
                ok=False,
                status="failed",
                failure_code="malformed_response",
                failure_message="The card gateway did not return a hosted checkout URL.",
                raw_request=payload,
                raw_response=body,
            )
        return ProviderResult(
            ok=True,
            status="pending",
            provider_reference=tracking_id,
            checkout_request_id=tracking_id,
            merchant_request_id=merchant_reference,
            redirect_url=redirect_url,
            message="Continue on the secure card payment page.",
            raw_request=payload,
            raw_response=body,
        )

    def query_status(self, *, payment) -> ProviderResult:
        """Return the authoritative status from GetTransactionStatus."""

        tracking_id = (
            payment.checkout_request_id
            or payment.provider_reference
            or str(payment.public_id)
        )
        if not self._configured():
            raise PaymentProviderError("Card gateway is not configured.")
        try:
            body = self._request(
                "GET",
                TRANSACTION_STATUS_PATH,
                params={"orderTrackingId": tracking_id},
                headers=self._bearer(),
            )
        except PaymentProviderError as exc:
            code = str(exc)
            if code == "network":
                return ProviderResult(
                    ok=False,
                    status="error",
                    failure_code="network",
                    failure_message="Could not reach the card gateway.",
                )
            return ProviderResult(
                ok=False,
                status="error",
                failure_code=code,
                failure_message="The card gateway did not answer the status query.",
            )

        code = _field(body, STATUS_CODE_FIELD, "status_code", "paymentStatus")
        description = str(
            _field(
                body,
                STATUS_DESCRIPTION_FIELD,
                "payment_status_description",
                "status_description",
                default="The gateway has not confirmed the payment yet.",
            )
        )
        result = ProviderResult(
            ok=True,
            status="pending",
            provider_reference=str(
                _field(body, TRACKING_FIELD, "order_tracking_id", default=tracking_id)
            ),
            merchant_request_id=str(
                _field(
                    body,
                    MERCHANT_REFERENCE_FIELD,
                    "merchant_reference",
                    default="",
                )
            ),
            amount=str(_field(body, AMOUNT_FIELD, default="")),
            currency=str(_field(body, CURRENCY_FIELD, default="")),
            message=description,
            raw_response=body,
        )
        if code in SUCCESS_CODES:
            result.status = "succeeded"
        elif code in FAILED_CODES:
            result.status = "failed"
            result.failure_code = str(code)
            result.failure_message = description
        elif code not in (None, "", 0, "0"):
            # Unknown non-zero codes are inconclusive, never a success.
            result.ok = False
            result.status = "error"
            result.failure_code = str(code)
            result.failure_message = description
        return result

    @staticmethod
    def verify_signature(
        *, payload: dict, headers: dict, secret: str = "", body: bytes = b""
    ) -> bool:
        """Verify the gateway IPN HMAC with a constant-time comparison."""

        return verify_hmac_signature(
            payload=payload,
            headers=headers,
            secret=secret,
            body=body,
            header_names=SIGNATURE_HEADERS,
        )

    def refund(self, *, payment, amount, reason: str = "") -> RefundResult:
        """Ask the gateway to return money; disabled by default."""

        if not settings.CARD_REFUNDS_VIA_API or not self._configured():
            return RefundResult(message="This refund requires manual settlement.")
        tracking_id = payment.provider_reference or payment.checkout_request_id
        if not tracking_id:
            return RefundResult(
                ok=False,
                status="failed",
                failure_code="missing_tracking_id",
                failure_message="No gateway transaction to refund.",
            )
        payload = {
            TRACKING_FIELD: tracking_id,
            "amount": int(amount),
            "currency": payment.currency,
            "reason": scrub_text(reason)[:255],
        }
        try:
            body = self._request(
                "POST",
                REFUND_PATH,
                json=payload,
                headers=self._bearer(),
            )
        except PaymentProviderError as exc:
            code = str(exc)
            return RefundResult(
                ok=False,
                status="failed" if code != "network" else "manual",
                failure_code=code,
                failure_message="The card gateway could not process the refund.",
                raw_request=payload,
            )
        status = str(_field(body, "status", "refund_status", default="")).lower()
        if status in ("completed", "succeeded", "success", "200"):
            return RefundResult(
                ok=True,
                status="succeeded",
                provider_reference=str(
                    _field(body, "refund_id", "transaction_id", default="")
                ),
                raw_request=payload,
                raw_response=body,
            )
        if status in ("failed", "rejected", "400"):
            return RefundResult(
                ok=False,
                status="failed",
                failure_code=status,
                failure_message=str(
                    _field(body, "message", default="The gateway rejected the refund.")
                ),
                raw_request=payload,
                raw_response=body,
            )
        # Unclear gateway answers stay in the finance queue, never marked paid.
        return RefundResult(
            status="manual",
            message="The gateway did not confirm the refund; finance must reconcile it.",
            raw_request=payload,
            raw_response=body,
        )
