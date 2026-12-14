"""Staff-only payment review, refund and manual-match endpoints.

Every action delegates to `payments.services`/`payments.refunds`, which write
the append-only `PaymentEvent` audit trail. Views here only validate input and
shape responses; they never calculate a price or a refund amount.
"""

from __future__ import annotations

import logging

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import CanAccessFrontDesk, CanManageFinance
from apps.bookings.models import Booking
from apps.common.audit import record_audit
from apps.payments.models import Payment, Refund
from apps.payments.refunds import (
    RefundError,
    available_for_refund,
    cancellation_refund_amount,
    create_refund,
    refunded_total,
    request_provider_refund,
)
from apps.payments.services import (
    PaymentError,
    complete_payment,
    refresh_payment_status,
)
from apps.payments.transitions import record_payment_event

logger = logging.getLogger(__name__)


def _payment_or_404(reference: str) -> Payment:
    payment = (
        Payment.objects.select_related("booking", "gym_pass")
        .filter(reference__iexact=reference)
        .first()
    )
    if payment is None:
        raise NotFound("We could not find that payment.")
    return payment


def _review_category(payment: Payment) -> str:
    reason = (payment.review_reason or "").lower()
    if payment.booking_id is None and payment.gym_pass_id is None:
        return "unmatched"
    if "amount" in reason or "partial" in reason:
        return "amount_mismatch"
    if "after" in reason or "late" in reason:
        return "late"
    return "other"


class PaymentReviewRowSerializer(serializers.Serializer):
    reference = serializers.CharField()
    public_id = serializers.UUIDField()
    purpose = serializers.CharField()
    purpose_display = serializers.CharField()
    provider = serializers.CharField()
    provider_display = serializers.CharField()
    status = serializers.CharField()
    status_display = serializers.CharField()
    amount = serializers.IntegerField()
    currency = serializers.CharField()
    booking_reference = serializers.CharField(allow_null=True, allow_blank=True)
    gym_pass_reference = serializers.CharField(allow_null=True, allow_blank=True)
    guest_name = serializers.CharField(allow_blank=True)
    phone = serializers.CharField(allow_blank=True)
    provider_reference = serializers.CharField(allow_blank=True)
    requires_review = serializers.BooleanField()
    review_reason = serializers.CharField(allow_blank=True)
    category = serializers.CharField()
    created_at = serializers.DateTimeField()
    paid_at = serializers.DateTimeField(allow_null=True)


class PaymentReviewResponseSerializer(serializers.Serializer):
    generated_at = serializers.DateTimeField()
    results = PaymentReviewRowSerializer(many=True)


class RefundRowSerializer(serializers.ModelSerializer):
    amount = serializers.IntegerField(read_only=True)

    class Meta:
        model = Refund
        fields = (
            "reference",
            "amount",
            "currency",
            "reason",
            "status",
            "provider_reference",
            "failure_message",
            "created_at",
        )


class RefundPreviewSerializer(serializers.Serializer):
    reference = serializers.CharField()
    currency = serializers.CharField()
    settled_amount = serializers.IntegerField()
    refunded_total = serializers.IntegerField()
    available = serializers.IntegerField()
    policy_amount = serializers.IntegerField()
    proposed_amount = serializers.IntegerField()
    cancellation_cutoff_hours = serializers.IntegerField()
    booking_checkin = serializers.DateField(allow_null=True)
    refunds = RefundRowSerializer(many=True)


class RefundRequestSerializer(serializers.Serializer):
    amount = serializers.IntegerField(min_value=1, required=False)
    reason = serializers.CharField(max_length=255)
    use_policy = serializers.BooleanField(default=False)


class ManualMatchRequestSerializer(serializers.Serializer):
    booking_reference = serializers.CharField(max_length=24)
    note = serializers.CharField(max_length=255, required=False, allow_blank=True)
    confirm = serializers.BooleanField(default=True)


class PaymentRowSerializer(serializers.Serializer):
    reference = serializers.CharField()
    public_id = serializers.UUIDField()
    status = serializers.CharField()
    amount = serializers.IntegerField()
    currency = serializers.CharField()
    booking_reference = serializers.CharField(allow_null=True, allow_blank=True)
    requires_review = serializers.BooleanField()
    review_reason = serializers.CharField(allow_blank=True)


class PaymentRefreshResponseSerializer(serializers.Serializer):
    reference = serializers.CharField()
    public_id = serializers.UUIDField()
    provider = serializers.CharField()
    provider_display = serializers.CharField()
    status = serializers.CharField()
    status_display = serializers.CharField()
    booking_reference = serializers.CharField(allow_null=True, allow_blank=True)
    requires_review = serializers.BooleanField()
    review_reason = serializers.CharField(allow_blank=True)
    changed = serializers.BooleanField()
    outcome = serializers.CharField()
    message = serializers.CharField(allow_blank=True)


@extend_schema(tags=["staff payments"])
class PaymentReviewQueueView(APIView):
    permission_classes = [CanAccessFrontDesk]

    @extend_schema(responses=PaymentReviewResponseSerializer)
    def get(self, request):
        rows = []
        payments = (
            Payment.objects.filter(requires_review=True)
            .select_related("booking", "gym_pass")
            .order_by("-created_at")[:200]
        )
        for payment in payments:
            booking = payment.booking
            gym_pass = payment.gym_pass
            rows.append(
                {
                    "reference": payment.reference,
                    "public_id": payment.public_id,
                    "purpose": payment.purpose,
                    "purpose_display": payment.get_purpose_display(),
                    "provider": payment.provider,
                    "provider_display": payment.get_provider_display(),
                    "status": payment.status,
                    "status_display": payment.get_status_display(),
                    "amount": int(payment.amount),
                    "currency": payment.currency,
                    "booking_reference": booking.reference if booking else None,
                    "gym_pass_reference": gym_pass.reference if gym_pass else None,
                    "guest_name": (
                        booking.guest_name
                        if booking
                        else gym_pass.full_name
                        if gym_pass
                        else ""
                    ),
                    "phone": (
                        booking.phone if booking else gym_pass.phone if gym_pass else ""
                    ),
                    "provider_reference": payment.provider_reference,
                    "requires_review": payment.requires_review,
                    "review_reason": payment.review_reason,
                    "category": _review_category(payment),
                    "created_at": payment.created_at,
                    "paid_at": payment.paid_at,
                }
            )
        return Response(
            {
                "generated_at": timezone.now(),
                "results": PaymentReviewRowSerializer(rows, many=True).data,
            }
        )


@extend_schema(tags=["staff payments"])
class PaymentRefreshView(APIView):
    """Ask the provider for a fresh status, for the front desk to re-check."""

    permission_classes = [CanAccessFrontDesk]

    @extend_schema(request=None, responses=PaymentRefreshResponseSerializer)
    def post(self, request, reference: str):
        payment = _payment_or_404(reference)
        result = refresh_payment_status(payment)
        record_audit(
            "payments.staff_refresh",
            actor=request.user,
            entity_type="payment",
            entity_id=str(payment.public_id),
            metadata={
                "outcome": result["outcome"],
                "status": result["status"],
                "changed": result["changed"],
            },
            request=request,
        )
        return Response(
            PaymentRefreshResponseSerializer(
                {
                    "reference": payment.reference,
                    "public_id": payment.public_id,
                    "provider": payment.provider,
                    "provider_display": payment.get_provider_display(),
                    "status": payment.status,
                    "status_display": payment.get_status_display(),
                    "booking_reference": (
                        payment.booking.reference if payment.booking else None
                    ),
                    "requires_review": payment.requires_review,
                    "review_reason": payment.review_reason,
                    "changed": result["changed"],
                    "outcome": result["outcome"],
                    "message": result["message"],
                }
            ).data
        )


@extend_schema(tags=["staff payments"], request=ManualMatchRequestSerializer)
class PaymentManualMatchView(APIView):
    permission_classes = [CanManageFinance]

    @extend_schema(responses=PaymentRowSerializer)
    def post(self, request, reference: str):
        payment = _payment_or_404(reference)
        serializer = ManualMatchRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        booking = (
            Booking.objects.filter(reference__iexact=data["booking_reference"])
            .select_related("room_type")
            .first()
        )
        if booking is None:
            raise ValidationError({"booking_reference": "No booking has that reference."})
        if payment.booking_id and payment.booking_id != booking.pk:
            raise ValidationError(
                {"booking_reference": "This payment already belongs to another booking."}
            )
        if payment.gym_pass_id:
            raise ValidationError(
                {"detail": "A day-pass payment cannot be matched to a room booking."}
            )
        if payment.amount != booking.total:
            raise ValidationError(
                {
                    "detail": (
                        f"The payment amount does not match this booking "
                        f"(expected KES {int(booking.total)})."
                    )
                }
            )

        with transaction.atomic():
            payment = Payment.objects.select_for_update().get(pk=payment.pk)
            payment.booking = booking
            payment.requires_review = False
            payment.review_reason = ""
            payment.save(
                update_fields=(
                    "booking",
                    "requires_review",
                    "review_reason",
                    "updated_at",
                )
            )
            record_payment_event(
                event_type="manual_confirmation",
                payment=payment,
                to_status=payment.status,
                actor=request.user,
                reason="Payment matched to a booking by finance",
                metadata={
                    "booking": booking.reference,
                    "note": data.get("note", ""),
                },
            )
            record_audit(
                "payments.manual_match",
                actor=request.user,
                entity_type="payment",
                entity_id=str(payment.public_id),
                metadata={"booking": booking.reference},
            )
            if data["confirm"] and payment.status in (
                Payment.Status.INITIATED,
                Payment.Status.PENDING,
            ):
                try:
                    payment = complete_payment(
                        payment=payment,
                        success=True,
                        provider_reference=payment.provider_reference,
                        raw_response={"matched_by_staff": True},
                    )
                except PaymentError as exc:
                    logger.exception(
                        "Manual payment match failed for payment reference=%s",
                        payment.reference,
                    )
                    raise ValidationError(
                        {
                            "detail": (
                                "We could not confirm this payment right now. "
                                "Please try again."
                            )
                        }
                    ) from exc

        return Response(
            PaymentRowSerializer(
                {
                    "reference": payment.reference,
                    "public_id": payment.public_id,
                    "status": payment.status,
                    "amount": int(payment.amount),
                    "currency": payment.currency,
                    "booking_reference": booking.reference,
                    "requires_review": payment.requires_review,
                    "review_reason": payment.review_reason,
                }
            ).data
        )


def _refund_preview(payment: Payment) -> dict:
    available = available_for_refund(payment)
    booking = payment.booking
    policy_amount = (
        cancellation_refund_amount(payment, checkin=booking.checkin)
        if booking is not None and available > 0
        else available
    )
    return {
        "reference": payment.reference,
        "currency": payment.currency,
        "settled_amount": int(payment.amount),
        "refunded_total": int(refunded_total(payment)),
        "available": int(available),
        "policy_amount": int(policy_amount),
        "proposed_amount": int(policy_amount),
        "cancellation_cutoff_hours": (
            getattr(booking, "cancellation_cutoff_hours", 24) or 24 if booking else 24
        ),
        "booking_checkin": booking.checkin if booking else None,
        "refunds": Refund.objects.filter(payment=payment).order_by("-created_at"),
    }


@extend_schema(tags=["staff payments"])
class PaymentRefundPreviewView(APIView):
    permission_classes = [CanManageFinance]

    @extend_schema(responses=RefundPreviewSerializer)
    def get(self, request, reference: str):
        payment = _payment_or_404(reference)
        return Response(RefundPreviewSerializer(_refund_preview(payment)).data)


@extend_schema(tags=["staff payments"], request=RefundRequestSerializer)
class PaymentRefundView(APIView):
    permission_classes = [CanManageFinance]

    @extend_schema(responses={201: RefundRowSerializer})
    def post(self, request, reference: str):
        payment = _payment_or_404(reference)
        serializer = RefundRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        kwargs = {
            "payment": payment,
            "reason": data["reason"],
            "actor": request.user,
        }
        if data.get("amount") is not None:
            kwargs["amount"] = data["amount"]
        elif data.get("use_policy") and payment.booking is not None:
            kwargs["policy_checkin"] = payment.booking.checkin
        try:
            refund = create_refund(**kwargs)
        except RefundError as exc:
            logger.exception(
                "Refund creation failed for payment reference=%s, actor_id=%s",
                payment.reference,
                getattr(request.user, "id", None),
            )
            raise ValidationError({"detail": exc.public_message}) from exc
        refund = request_provider_refund(refund, actor=request.user)
        return Response(
            RefundRowSerializer(refund).data, status=status.HTTP_201_CREATED
        )

    @extend_schema(responses=RefundPreviewSerializer)
    def get(self, request, reference: str):
        payment = _payment_or_404(reference)
        return Response(RefundPreviewSerializer(_refund_preview(payment)).data)
