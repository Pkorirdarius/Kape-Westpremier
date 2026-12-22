from __future__ import annotations

from rest_framework import serializers

from apps.common.serializers import KesField
from apps.common.utils import normalise_kenyan_phone

from .models import Payment
from .providers.base import ProviderResult


def payment_summary(payment: Payment) -> dict:
    instructions = {}
    if payment.provider == Payment.Provider.BANK_TRANSFER:
        from .providers.card import BankTransferProvider

        instructions = BankTransferProvider().instructions()
        if payment.booking_id:
            instructions = {
                **instructions,
                "reference": payment.booking.reference,
                "narration": payment.booking.reference,
            }
    return {
        "reference": payment.reference,
        "public_id": str(payment.public_id),
        "provider": payment.provider,
        "provider_display": payment.get_provider_display(),
        "status": payment.status,
        "amount": int(payment.amount),
        "checkout_request_id": payment.checkout_request_id,
        "failure_message": payment.failure_message,
        "redirect_url": payment.redirect_url,
        "requires_review": payment.requires_review,
        "paid_at": payment.paid_at.isoformat() if payment.paid_at else None,
        "instructions": instructions,
    }


class PaymentInitiateSerializer(serializers.Serializer):
    method = serializers.ChoiceField(choices=Payment.Provider.choices)
    phone = serializers.CharField(max_length=32, required=False, allow_blank=True)
    email = serializers.EmailField(required=False, allow_blank=True)
    idempotency_key = serializers.CharField(
        max_length=80, required=False, allow_blank=True
    )

    def validate(self, attrs):
        method = attrs["method"]
        phone = attrs.get("phone", "")
        if method == Payment.Provider.MPESA:
            if not phone:
                raise serializers.ValidationError(
                    {"phone": "Enter the M-Pesa phone number."}
                )
            try:
                attrs["phone"] = normalise_kenyan_phone(phone)
            except ValueError as exc:
                raise serializers.ValidationError({"phone": str(exc)}) from exc
        elif phone:
            try:
                attrs["phone"] = normalise_kenyan_phone(phone)
            except ValueError as exc:
                raise serializers.ValidationError({"phone": str(exc)}) from exc
        return attrs


class PaymentSerializer(serializers.ModelSerializer):
    amount = KesField(read_only=True)
    provider_display = serializers.CharField(source="get_provider_display")
    purpose_display = serializers.CharField(source="get_purpose_display")
    instructions = serializers.SerializerMethodField()
    booking_reference = serializers.CharField(source="booking.reference", read_only=True, allow_null=True)

    class Meta:
        model = Payment
        fields = (
            "reference",
            "public_id",
            "purpose",
            "purpose_display",
            "provider",
            "provider_display",
            "status",
            "amount",
            "currency",
            "phone",
            "provider_reference",
            "checkout_request_id",
            "failure_code",
            "failure_message",
            "redirect_url",
            "requires_review",
            "review_reason",
            "paid_at",
            "created_at",
            "booking_reference",
            "instructions",
        )

    def get_instructions(self, obj) -> dict:
        return payment_summary(obj)["instructions"]


class PaymentInitiateResponseSerializer(serializers.Serializer):
    payment = PaymentSerializer()
    message = serializers.CharField(allow_blank=True)
    sandbox = serializers.BooleanField()


class ProviderResultSerializer(serializers.Serializer):
    ok = serializers.BooleanField()
    status = serializers.CharField()
    provider_reference = serializers.CharField()
    checkout_request_id = serializers.CharField()
    message = serializers.CharField()
    sandbox = serializers.BooleanField()


def result_payload(result: ProviderResult) -> dict:
    return {
        "ok": result.ok,
        "status": result.status,
        "provider_reference": result.provider_reference,
        "checkout_request_id": result.checkout_request_id,
        "message": result.message,
        "sandbox": result.sandbox,
    }


class SandboxCompleteSerializer(serializers.Serializer):
    success = serializers.BooleanField(default=True)
    failure_code = serializers.CharField(required=False, allow_blank=True)
    failure_message = serializers.CharField(required=False, allow_blank=True)


class PaymentMethodRowSerializer(serializers.Serializer):
    code = serializers.CharField()
    label = serializers.CharField()
    enabled = serializers.BooleanField()


class PaymentMethodsResponseSerializer(serializers.Serializer):
    methods = PaymentMethodRowSerializer(many=True)
    bank = serializers.JSONField()
    sandbox = serializers.BooleanField()


class WebhookAckSerializer(serializers.Serializer):
    status = serializers.CharField(required=False)
    ResultCode = serializers.IntegerField(required=False)
    ResultDesc = serializers.CharField(required=False)


class CardPaymentStatusSerializer(serializers.Serializer):
    """Minimal guest-safe view for hosted-checkout return/cancel pages."""

    public_id = serializers.UUIDField()
    status = serializers.CharField()
    status_display = serializers.CharField()
    provider = serializers.CharField()
    amount = KesField(read_only=True)
    currency = serializers.CharField()
    requires_review = serializers.BooleanField()
    message = serializers.SerializerMethodField()

    def get_message(self, obj) -> str:
        if obj.get("requires_review"):
            return "We are checking this payment. Our team has been notified."
        return {
            "initiated": "Your payment has not started yet.",
            "pending": "We are waiting for the payment provider to confirm.",
            "succeeded": "Your payment has been received.",
            "partially_refunded": "Part of this payment has been returned.",
            "refunded": "This payment has been returned.",
            "failed": "The payment was not completed.",
            "cancelled": "The payment was cancelled.",
            "expired": "The payment window has closed.",
        }.get(obj.get("status"), "We could not confirm the payment status.")


class CardVerificationRequestSerializer(serializers.Serializer):
    """Contact details used only to prove the guest owns the payment."""

    reference = serializers.CharField(
        max_length=24, required=False, allow_blank=True
    )
    email = serializers.EmailField(required=False, allow_blank=True)
    phone = serializers.CharField(max_length=32, required=False, allow_blank=True)
    website = serializers.CharField(required=False, allow_blank=True)
    form_started_at = serializers.IntegerField(required=False)

    def validate(self, attrs):
        if not (attrs.get("email") or attrs.get("phone")):
            raise serializers.ValidationError(
                {"detail": "Provide the email or phone used for the booking."}
            )
        return attrs


class BankProofUploadSerializer(serializers.Serializer):
    reference = serializers.CharField(max_length=24)
    email = serializers.EmailField(required=False, allow_blank=True)
    phone = serializers.CharField(max_length=32, required=False, allow_blank=True)
    note = serializers.CharField(max_length=255, required=False, allow_blank=True)
    file = serializers.FileField()

    def validate(self, attrs):
        if not (attrs.get("email") or attrs.get("phone")):
            raise serializers.ValidationError({"detail": "Provide the email or phone used for the booking."})
        return attrs
