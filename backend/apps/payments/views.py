from __future__ import annotations

import hashlib
import hmac
import json
from pathlib import Path

from django.conf import settings
from django.core.files.base import ContentFile
from django.db.models import Count
from django.http import FileResponse
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_exempt
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.bookings.models import Booking
from apps.bookings.services.bookings import verify_contact
from apps.common.anti_spam import (
    BAD_TIMESTAMP,
    HONEYPOT,
    TOO_FAST,
    blocked_reason,
    not_found_response,
    record_blocked_submission,
    too_fast_response,
)
from apps.common.utils import normalise_kenyan_phone
from apps.facilities.models import GymDayPass
from apps.payments.card import process_card_ipn, verify_card_payment
from apps.payments.models import BankTransferProof, Payment
from apps.payments.mpesa import (
    ACCEPTED,
    REJECTED,
    process_c2b_confirmation,
    process_c2b_validation,
)
from apps.payments.providers.card import BankTransferProvider
from apps.payments.providers.registry import ProviderDisabled, get_configured_provider, is_enabled
from apps.payments.serializers import (
    BankProofUploadSerializer,
    CardPaymentStatusSerializer,
    CardVerificationRequestSerializer,
    PaymentInitiateResponseSerializer,
    PaymentInitiateSerializer,
    PaymentMethodsResponseSerializer,
    PaymentSerializer,
    SandboxCompleteSerializer,
    WebhookAckSerializer,
    payment_summary,
)
from apps.payments.services import (
    InvalidCallback,
    PaymentError,
    complete_payment,
    initiate_booking_payment,
    initiate_gym_payment,
    process_mpesa_callback,
)
from apps.payments.transitions import record_security_event
from apps.payments.banking import MAX_PROOFS_PER_PAYMENT, validate_proof_upload


def _booking_or_404(reference: str) -> Booking:
    booking = (
        Booking.objects.select_related("room_type", "rate_plan", "meal_plan")
        .filter(reference__iexact=reference)
        .first()
    )
    if booking is None:
        raise NotFound("We could not find that booking.")
    return booking


def _payment_or_404(reference: str) -> Payment:
    payment = Payment.objects.filter(reference__iexact=reference).first()
    if payment is None:
        raise NotFound("We could not find that payment.")
    return payment


def _simulation_enabled() -> bool:
    """True only when both development switches are on."""

    return bool(
        settings.PAYMENTS_SANDBOX and settings.PAYMENT_SIMULATION_ALLOWED
    )


import ipaddress


def _ip_in_trusted_proxies(ip: str, trusted_proxies) -> bool:
    value = str(ip or "").strip()
    if not value:
        return False
    for entry in trusted_proxies or ():
        candidate = str(entry or "").strip()
        if not candidate:
            continue
        try:
            if "/" in candidate:
                if ipaddress.ip_address(value) in ipaddress.ip_network(candidate, strict=False):
                    return True
            elif value == candidate:
                return True
        except ValueError:
            continue
    return False


def _trusted_client_ip(request) -> str:
    """Return the real client IP, trusting X-Forwarded-For only from trusted proxies.

    ``X-Forwarded-For`` is client-controlled. We only read it when the immediate
    peer (``REMOTE_ADDR``) matches configured ``TRUSTED_PROXY_IPS`` (exact IP or
    CIDR). The client IP is then taken from the right side (``addrs[-num_proxies]``),
    so a spoofed leftmost value is ignored. If ``TRUSTED_PROXY_IPS`` is not
    configured, XFF is not trusted and ``REMOTE_ADDR`` is returned.
    """

    remote_addr = str(request.META.get("REMOTE_ADDR", "") or "").strip()
    trusted_proxies = tuple(getattr(settings, "TRUSTED_PROXY_IPS", ()) or ())
    num_proxies = max(1, int(getattr(settings, "NUM_PROXIES", 0) or 0))
    xff = request.headers.get("x-forwarded-for") or request.META.get(
        "HTTP_X_FORWARDED_FOR"
    )

    if trusted_proxies and _ip_in_trusted_proxies(remote_addr, trusted_proxies) and xff:
        addrs = [part.strip() for part in str(xff).split(",") if part.strip()]
        if addrs:
            # Trusted proxy appends the real client IP; take the entry just
            # left of the trusted-proxy suffix (right-side trust).
            index = max(0, len(addrs) - num_proxies)
            return addrs[index]

    return remote_addr


def _callback_authorised(request, *, secret: str = "", allowed_ips=()) -> None:
    """Reject unauthorised M-Pesa callbacks before any payment state changes.

    Safaricom Daraja callbacks are not signed and cannot carry a custom auth
    header, so the production control is an IP allow-list sourced from
    Safaricom's current Daraja documentation and confirmed at launch. The IP is
    resolved with the trusted-proxy rule (``NUM_PROXIES``); spoofed left-hand
    ``X-Forwarded-For`` entries are never trusted.

    An optional ``X-Callback-Secret`` is supported only for a trusted internal
    relay that injects it after receiving the real Daraja callback. It is not a
    provider-sent control and must never be placed in callback URLs.
    """

    if secret:
        supplied = request.headers.get("X-Callback-Secret", "")
        if not hmac.compare_digest(str(supplied), str(secret)):
            raise PermissionDenied("Invalid callback secret.")
    if allowed_ips:
        client_ip = _trusted_client_ip(request)
        if client_ip not in set(allowed_ips):
            raise PermissionDenied("Callback source is not allowed.")


def _card_status_payload(payment: Payment) -> dict:
    """Guest-safe status fields; no internal ids, rooms or inventory counts."""

    return {
        "public_id": str(payment.public_id),
        "status": payment.status,
        "status_display": payment.get_status_display(),
        "provider": payment.provider,
        "amount": int(payment.amount),
        "currency": payment.currency,
        "requires_review": payment.requires_review,
    }


def _card_access_allowed(request, payment: Payment, data: dict) -> bool:
    """Require staff roles or a booking reference plus verified contact."""

    user = request.user
    if (
        getattr(user, "is_authenticated", False)
        and user.is_active
        and (
            user.is_superuser
            or user.capabilities["manage_bookings"]
            or user.capabilities["view_guest_data"]
        )
    ):
        return True

    reference = str(data.get("reference", "")).strip().upper()
    email = str(data.get("email", "")).strip()
    phone = str(data.get("phone", "")).strip()
    if not reference:
        return False
    if payment.booking_id:
        booking = Booking.objects.filter(reference__iexact=reference).first()
        return bool(
            booking
            and booking.pk == payment.booking_id
            and verify_contact(booking, email=email, phone=phone)
        )
    if payment.gym_pass_id:
        gym_pass = GymDayPass.objects.filter(reference__iexact=reference).first()
        if not gym_pass or gym_pass.pk != payment.gym_pass_id or not phone:
            return False
        try:
            return gym_pass.phone == normalise_kenyan_phone(phone)
        except ValueError:
            return False
    return False


@extend_schema(tags=["payments"])
class PaymentMethodsView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(responses=PaymentMethodsResponseSerializer)
    def get(self, request):
        bank = BankTransferProvider().instructions() if is_enabled(Payment.Provider.BANK_TRANSFER) else {}
        return Response(
            {
                "methods": [
                    {"code": "mpesa", "label": "M-Pesa", "enabled": is_enabled(Payment.Provider.MPESA)},
                    {"code": "card", "label": "Card", "enabled": is_enabled(Payment.Provider.CARD)},
                    {"code": "bank_transfer", "label": "Bank transfer", "enabled": is_enabled(Payment.Provider.BANK_TRANSFER)},
                ],
                "bank": bank,
                "sandbox": _simulation_enabled(),
            }
        )


@extend_schema(tags=["payments"], request=PaymentInitiateSerializer)
class BookingPaymentInitiateView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "payment"

    @extend_schema(responses={201: PaymentInitiateResponseSerializer})
    def post(self, request, reference: str):
        reason = blocked_reason(request.data)
        if reason in (HONEYPOT, BAD_TIMESTAMP):
            record_blocked_submission("payment", reason)
            return not_found_response("We could not find a booking with those details.")
        if reason == TOO_FAST:
            record_blocked_submission("payment", reason)
            return too_fast_response()
        booking = _booking_or_404(reference)
        serializer = PaymentInitiateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        email = (data.get("email") or "").strip()
        phone = (data.get("phone") or "").strip()
        if not verify_contact(booking, email=email, phone=phone):
            raise NotFound("We could not find a booking with those details.")
        if booking.status not in ("held", "pending_payment"):
            raise ValidationError(
                {"detail": "This booking is not awaiting payment."}
            )

        try:
            payment = initiate_booking_payment(
                booking=booking,
                method=data["method"],
                phone=phone,
                idempotency_key=data.get("idempotency_key")
                or request.headers.get("Idempotency-Key")
                or None,
            )
        except PaymentError as exc:
            raise ValidationError({"detail": str(exc)})

        payment.refresh_from_db()
        return Response(
            {
                "payment": PaymentSerializer(payment).data,
                "message": payment.failure_message or "",
                "sandbox": _simulation_enabled(),
            },
            status=status.HTTP_201_CREATED,
        )


@extend_schema(tags=["payments"])
class PaymentDetailView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "lookup"

    @extend_schema(responses=PaymentSerializer)
    def get(self, request, reference: str):
        payment = _payment_or_404(reference)
        return Response(PaymentSerializer(payment).data)


@extend_schema(tags=["payments"], request=BankProofUploadSerializer)
class BankProofUploadView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "payment"
    parser_classes = [MultiPartParser, FormParser]

    @extend_schema(request=BankProofUploadSerializer, responses={201: dict})
    def post(self, request, public_id):
        payment = Payment.objects.select_related("booking").filter(
            public_id=public_id,
            provider=Payment.Provider.BANK_TRANSFER,
        ).first()
        if payment is None:
            raise NotFound("We could not find that payment.")
        serializer = BankProofUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        booking = payment.booking
        if not booking or not verify_contact(
            booking,
            email=str(data.get("email", "")).strip(),
            phone=str(data.get("phone", "")).strip(),
        ):
            raise NotFound("We could not find that payment.")
        if str(data["reference"]).strip().upper() != booking.reference.upper():
            raise NotFound("We could not find that payment.")
        if payment.status not in (Payment.Status.PENDING, Payment.Status.INITIATED):
            raise ValidationError({"detail": "This payment can no longer receive proof uploads."})
        if payment.bank_proofs.count() >= MAX_PROOFS_PER_PAYMENT:
            raise ValidationError({"detail": "The maximum number of proof files has been reached."})

        upload = data["file"]
        ext, sanitized = validate_proof_upload(upload)
        proof = BankTransferProof(
            payment=payment,
            original_name=getattr(upload, "name", "proof")[:255],
            content_type=str(getattr(upload, "content_type", ""))[:100],
            size_bytes=len(sanitized),
            sha256=hashlib.sha256(sanitized).hexdigest(),
            note=str(data.get("note", ""))[:255],
        )
        proof.file.save(f"proof{ext}", ContentFile(sanitized), save=False)
        proof.save()

        # Flag for staff review; upload never confirms money.
        if not payment.requires_review:
            payment.requires_review = True
            payment.review_reason = "Payment proof uploaded; awaiting staff verification."
            payment.save(update_fields=("requires_review", "review_reason", "updated_at"))

        record_security_event(
            kind="bank_proof_uploaded",
            detail="Guest uploaded bank transfer proof.",
            payment=payment,
            metadata={"booking": booking.reference, "proof_id": proof.pk},
        )
        try:
            from apps.payments.bank_transfer import notify_bank_transfer_proof_received

            notify_bank_transfer_proof_received(payment)
        except Exception:
            pass

        return Response(
            {"status": "received", "message": "Proof uploaded. Our team will verify the payment."},
            status=status.HTTP_201_CREATED,
        )


@extend_schema(tags=["payments"])
class BankProofDownloadView(APIView):
    permission_classes = [AllowAny]  # checked manually

    def get(self, request, proof_id: int):
        user = request.user
        if not (
            getattr(user, "is_authenticated", False)
            and user.is_active
            and (
                user.is_superuser
                or user.capabilities.get("manage_bookings")
                or user.capabilities.get("manage_finance")
                or user.capabilities.get("view_guest_data")
            )
        ):
            raise PermissionDenied("You do not have permission to view this file.")
        proof = BankTransferProof.objects.select_related("payment").filter(pk=proof_id).first()
        if proof is None:
            raise NotFound("Not found.")
        # For S3-compatible/object storage backends that support signed URLs.
        storage = proof.file.storage
        expires = int(getattr(settings, "BANK_PROOF_SIGNED_URL_SECONDS", 300))
        if hasattr(storage, "url"):
            try:
                url = storage.url(proof.file.name, expire=expires)
            except TypeError:
                url = storage.url(proof.file.name)
            except Exception:
                url = ""
            if url and url.startswith("http"):
                from django.shortcuts import redirect
                return redirect(url)
        return FileResponse(
            proof.file.open("rb"),
            as_attachment=True,
            filename=f"proof-{proof.payment.reference}{Path(proof.file.name).suffix.lower()}",
        )


@extend_schema(tags=["payments"])
class SandboxCompleteView(APIView):
    """Development-only helper that completes a payment without a gateway."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "payment"

    @extend_schema(request=SandboxCompleteSerializer, responses=PaymentSerializer)
    def post(self, request, reference: str):
        # Two independent guards: the settings flag and the simulation switch.
        # Production forces both off and refuses to start otherwise.
        if not (
            settings.PAYMENTS_SANDBOX
            and settings.PAYMENT_SIMULATION_ALLOWED
        ):
            raise NotFound("Not available.")
        payment = _payment_or_404(reference)
        serializer = SandboxCompleteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        payment = complete_payment(
            payment=payment,
            success=data["success"],
            provider_reference=f"SANDBOX-{payment.reference}",
            failure_code=data.get("failure_code", ""),
            failure_message=data.get("failure_message", ""),
            raw_response={"sandbox": True, "success": data["success"]},
        )
        return Response(PaymentSerializer(payment).data)


@method_decorator(csrf_exempt, name="dispatch")
class MpesaWebhookView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(
        tags=["webhooks"],
        request=None,
        responses={200: None},
        parameters=[
            OpenApiParameter(
                "X-Callback-Secret",
                str,
                OpenApiParameter.HEADER,
                required=False,
                description=(
                    "Optional shared secret for a trusted internal relay only. "
                    "Safaricom Daraja does not send this header; production "
                    "auth relies on the configured source-IP allow-list."
                ),
            )
        ],
    )
    def post(self, request):
        _callback_authorised(
            request,
            secret=getattr(settings, "MPESA_CALLBACK_SECRET", ""),
            allowed_ips=getattr(settings, "MPESA_ALLOWED_IPS", ()),
        )
        try:
            process_mpesa_callback(request.data, signature_valid=True)
        except InvalidCallback as exc:
            raise ValidationError({"detail": str(exc)}) from exc
        return Response({"ResultCode": 0, "ResultDesc": "Accepted"})


@method_decorator(csrf_exempt, name="dispatch")
class MpesaC2BValidationView(APIView):
    """Daraja C2B validation URL: accept only traceable, expected money."""

    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(
        tags=["webhooks"], request=None, responses=WebhookAckSerializer
    )
    def post(self, request):
        _callback_authorised(
            request,
            secret=getattr(settings, "MPESA_CALLBACK_SECRET", ""),
            allowed_ips=getattr(settings, "MPESA_ALLOWED_IPS", ()),
        )
        try:
            result = process_c2b_validation(request.data, signature_valid=True)
        except InvalidCallback as exc:
            record_security_event(
                kind="invalid_c2b_payload", detail=str(exc)
            )
            result = REJECTED
        return Response(result)


@method_decorator(csrf_exempt, name="dispatch")
class MpesaC2BConfirmationView(APIView):
    """Daraja C2B confirmation URL: apply money only after validation."""

    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(
        tags=["webhooks"], request=None, responses=WebhookAckSerializer
    )
    def post(self, request):
        _callback_authorised(
            request,
            secret=getattr(settings, "MPESA_CALLBACK_SECRET", ""),
            allowed_ips=getattr(settings, "MPESA_ALLOWED_IPS", ()),
        )
        try:
            result = process_c2b_confirmation(request.data, signature_valid=True)
        except InvalidCallback as exc:
            # Safaricom retries unacknowledged confirmations; acknowledge a
            # malformed body but leave no payment state changed and log it.
            record_security_event(
                kind="invalid_c2b_payload", detail=str(exc)
            )
            result = ACCEPTED
        return Response(result)


@method_decorator(csrf_exempt, name="dispatch")
class CardWebhookView(APIView):
    """Retired unsigned callback path.

    The hosted gateway now posts to /webhooks/card/ipn/. This old path must not
    settle payments or accept provider callbacks; return 410 Gone so stale
    registrations are surfaced during launch testing.
    """

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "webhook"

    @extend_schema(request=None, responses=WebhookAckSerializer)
    def post(self, request):
        record_security_event(
            kind="legacy_card_webhook",
            detail="A card callback was sent to the retired endpoint.",
        )
        return Response(
            {"detail": "This callback endpoint has been retired. Use /api/v1/payments/webhooks/card/ipn/."},
            status=status.HTTP_410_GONE,
        )


@method_decorator(csrf_exempt, name="dispatch")
class CardIpnView(APIView):
    """Hosted-checkout IPN trigger.

    Pesapal's v3 docs do not document a signed IPN webhook; the IPN carries only
    order identifiers and is treated as an untrusted trigger. Settlement always
    re-queries Pesapal's GetTransactionStatus and only settles when amount,
    currency and merchant reference match the stored payment.

    Optional HMAC verification is available for a relay/provider that does sign
    the exact body (``CARD_IPN_SIGNATURE_REQUIRED=true`` + ``CARD_CALLBACK_SECRET``).
    Responses stay generic; details go to the append-only event log.
    """

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "webhook"

    @extend_schema(
        tags=["webhooks"],
        request=None,
        responses=WebhookAckSerializer,
    )
    def post(self, request):
        try:
            payload = json.loads(request.body or b"{}")
        except (ValueError, UnicodeDecodeError):
            payload = {}
        if not isinstance(payload, dict):
            payload = {}

        signature_required = bool(getattr(settings, "CARD_IPN_SIGNATURE_REQUIRED", False))
        expected = str(getattr(settings, "CARD_CALLBACK_SECRET", "") or "")
        signature_valid = True
        if signature_required:
            signature_valid = False
            if expected:
                try:
                    provider = get_configured_provider(Payment.Provider.CARD)
                except ProviderDisabled:
                    provider = None
                if provider is not None:
                    signature_valid = provider.verify_signature(
                        payload=payload,
                        headers=request.headers,
                        secret=expected,
                        body=request.body,
                    )
            if not signature_valid:
                record_security_event(
                    kind="invalid_card_ipn_signature",
                    detail="A card IPN failed HMAC verification.",
                )
                return Response({"status": "accepted"})

        try:
            process_card_ipn(payload, signature_valid=signature_valid)
        except InvalidCallback:
            record_security_event(
                kind="invalid_card_ipn_payload",
                detail="A card IPN did not contain a usable event id.",
            )
        return Response({"status": "accepted"})


@extend_schema(tags=["payments"])
class CardPaymentStatusView(APIView):
    """Return/cancel/status handler using the unguessable public UUID.

    It re-runs the same server-side verification as the IPN, but the page never
    marks a payment paid itself. Guest access needs a booking reference plus the
    email/phone already used for the booking, or an authorised staff role.
    """

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "payment"

    @extend_schema(
        request=CardVerificationRequestSerializer,
        responses=CardPaymentStatusSerializer,
    )
    def post(self, request, public_id):
        reason = blocked_reason(request.data)
        if reason in (HONEYPOT, BAD_TIMESTAMP):
            record_blocked_submission("payment", reason)
            return not_found_response("We could not find that payment.")
        if reason == TOO_FAST:
            record_blocked_submission("payment", reason)
            return too_fast_response()

        serializer = CardVerificationRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payment = Payment.objects.filter(
            public_id=public_id, provider=Payment.Provider.CARD
        ).first()
        if payment is None or not _card_access_allowed(request, payment, serializer.validated_data):
            raise NotFound("We could not find that payment.")

        verify_card_payment(payment, source="return")
        payment.refresh_from_db()
        return Response(
            CardPaymentStatusSerializer(_card_status_payload(payment)).data
        )


@extend_schema(tags=["payments"], request=PaymentInitiateSerializer)
class GymPaymentInitiateView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "payment"

    @extend_schema(
        request=PaymentInitiateSerializer,
        responses={201: PaymentInitiateResponseSerializer},
    )
    def post(self, request, reference: str):
        reason = blocked_reason(request.data)
        if reason in (HONEYPOT, BAD_TIMESTAMP):
            record_blocked_submission("payment", reason)
            return not_found_response("We could not find that day pass.")
        if reason == TOO_FAST:
            record_blocked_submission("payment", reason)
            return too_fast_response()
        gym_pass = GymDayPass.objects.filter(reference__iexact=reference).first()
        if gym_pass is None:
            raise NotFound("We could not find that day pass.")
        serializer = PaymentInitiateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        if gym_pass.phone != data.get("phone"):
            raise NotFound("We could not find that day pass.")
        try:
            payment = initiate_gym_payment(
                gym_pass=gym_pass,
                method=data["method"],
                phone=data.get("phone", ""),
                idempotency_key=data.get("idempotency_key")
                or request.headers.get("Idempotency-Key")
                or None,
            )
        except PaymentError as exc:
            raise ValidationError({"detail": str(exc)})
        return Response(
            {
                "payment": PaymentSerializer(payment).data,
                "message": payment.failure_message,
                "sandbox": _simulation_enabled(),
            },
            status=status.HTTP_201_CREATED,
        )
