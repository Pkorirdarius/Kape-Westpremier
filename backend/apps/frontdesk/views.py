from __future__ import annotations

import logging
from datetime import timedelta

from django.db import transaction
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers, status
from rest_framework.response import Response
from django.utils.decorators import method_decorator
from rest_framework.views import APIView

from apps.accounts.permissions import CanAccessFrontDesk, CanConfirmBankTransfer
from apps.bookings.models import Booking
from apps.bookings.state import IllegalTransition
from apps.common.models import HotelSetting

from .models import DeskAction
from .services import (
    NEW_BOOKING_ALERT_MINUTES,
    ActionError,
    acknowledge_booking_alert,
    apply_action,
    bank_transfer_queue,
    escalate_overdue_items,
    frontdesk_queue,
    new_booking_alerts,
    recent_activity,
    room_allocation_alerts,
)

logger = logging.getLogger(__name__)


class DeskActionRequestSerializer(serializers.Serializer):
    entity_type = serializers.ChoiceField(choices=DeskAction.Entity.choices)
    entity_id = serializers.IntegerField(min_value=1)
    action = serializers.ChoiceField(choices=("confirm", "decline", "undo"))
    bank_reference = serializers.CharField(max_length=120, required=False, allow_blank=True)
    amount = serializers.IntegerField(min_value=1, required=False)


class DeskActionSerializer(serializers.ModelSerializer):
    actor_name = serializers.SerializerMethodField()

    class Meta:
        model = DeskAction
        fields = (
            "id",
            "entity_type",
            "entity_id",
            "action",
            "previous_status",
            "new_status",
            "actor_name",
            "undo_deadline",
            "undone_at",
            "created_at",
        )

    def get_actor_name(self, obj) -> str:
        return obj.actor.get_full_name() if obj.actor else "System"


class QueueItemSerializer(serializers.Serializer):
    entity_type = serializers.CharField()
    id = serializers.IntegerField()
    reference = serializers.CharField()
    guest_name = serializers.CharField()
    phone = serializers.CharField()
    summary = serializers.CharField()
    amount = serializers.IntegerField(allow_null=True)
    status = serializers.CharField()
    payment_status = serializers.CharField()
    created_at = serializers.DateTimeField()
    deadline_at = serializers.DateTimeField()
    seconds_remaining = serializers.IntegerField()
    overdue = serializers.BooleanField()
    actions = serializers.ListField(child=serializers.CharField())


class RoomAllocationAlertSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    room_type = serializers.CharField(allow_blank=True)
    checkin = serializers.DateField()
    checkout = serializers.DateField()
    created_at = serializers.DateTimeField()


class QueueResponseSerializer(serializers.Serializer):
    generated_at = serializers.DateTimeField()
    target_minutes = serializers.IntegerField()
    escalate_minutes = serializers.IntegerField()
    undo_seconds = serializers.IntegerField()
    new_booking_count = serializers.IntegerField()
    new_booking_window_minutes = serializers.IntegerField()
    new_bookings = serializers.ListField(child=serializers.DictField(), required=False)
    room_allocation_alerts = RoomAllocationAlertSerializer(many=True, required=False)
    items = QueueItemSerializer(many=True)


class NewBookingAlertSerializer(serializers.Serializer):
    booking_id = serializers.IntegerField()
    reference = serializers.CharField()
    guest_name = serializers.CharField()
    phone = serializers.CharField()
    room_type = serializers.CharField()
    checkin = serializers.DateField()
    checkout = serializers.DateField()
    guests = serializers.IntegerField()
    nights = serializers.IntegerField()
    amount = serializers.IntegerField()
    status = serializers.CharField()
    created_at = serializers.DateTimeField()
    deadline_at = serializers.DateTimeField()
    seconds_remaining = serializers.IntegerField()
    acknowledged_at = serializers.DateTimeField(allow_null=True)
    acknowledged_by = serializers.CharField(allow_blank=True)


class AcknowledgeAlertRequestSerializer(serializers.Serializer):
    booking_id = serializers.IntegerField(min_value=1)


class ActivityRowSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    entity_type = serializers.CharField()
    entity_id = serializers.IntegerField()
    action = serializers.CharField()
    previous_status = serializers.CharField()
    new_status = serializers.CharField()
    actor = serializers.CharField()
    created_at = serializers.DateTimeField()
    undone_at = serializers.DateTimeField(allow_null=True)


class ActivityResponseSerializer(serializers.Serializer):
    results = ActivityRowSerializer(many=True)


class EscalateResponseSerializer(serializers.Serializer):
    escalated = serializers.IntegerField()


class BankProofSummarySerializer(serializers.Serializer):
    id = serializers.IntegerField()
    created_at = serializers.DateTimeField()
    note = serializers.CharField(allow_blank=True)
    original_name = serializers.CharField(allow_blank=True)
    size_bytes = serializers.IntegerField()


class BankQueueItemSerializer(serializers.Serializer):
    payment_public_id = serializers.UUIDField()
    payment_reference = serializers.CharField()
    booking_id = serializers.IntegerField()
    booking_reference = serializers.CharField()
    guest_name = serializers.CharField()
    phone = serializers.CharField()
    amount = serializers.IntegerField()
    currency = serializers.CharField()
    provider_reference = serializers.CharField(allow_blank=True)
    status = serializers.CharField()
    requires_review = serializers.BooleanField()
    review_reason = serializers.CharField(allow_blank=True)
    hold_expires_at = serializers.DateTimeField(allow_null=True)
    seconds_left = serializers.IntegerField(allow_null=True)
    overdue = serializers.BooleanField()
    proof_count = serializers.IntegerField()
    latest_proof_at = serializers.DateTimeField(allow_null=True)
    proofs = BankProofSummarySerializer(many=True)
    target_minutes = serializers.IntegerField()


class BankQueueResponseSerializer(serializers.Serializer):
    generated_at = serializers.DateTimeField()
    items = BankQueueItemSerializer(many=True)


@extend_schema(tags=["front desk"])
class FrontDeskQueueView(APIView):
    permission_classes = [CanAccessFrontDesk]

    @extend_schema(responses=QueueResponseSerializer)
    def get(self, request):
        settings_obj = HotelSetting.load()
        items = frontdesk_queue()
        now = timezone.now()
        alerts = new_booking_alerts()
        new_booking_count = sum(1 for alert in alerts if not alert["acknowledged_at"])
        return Response(
            {
                "generated_at": now.isoformat(),
                "target_minutes": settings_obj.frontdesk_target_minutes,
                "escalate_minutes": settings_obj.frontdesk_escalate_minutes,
                "undo_seconds": settings_obj.frontdesk_undo_seconds,
                "new_booking_count": new_booking_count,
                "new_booking_window_minutes": NEW_BOOKING_ALERT_MINUTES,
                "new_bookings": alerts,
                "room_allocation_alerts": room_allocation_alerts(),
                "items": items,
            }
        )


@extend_schema(tags=["front desk"], request=AcknowledgeAlertRequestSerializer)
class FrontDeskAcknowledgeAlertView(APIView):
    permission_classes = [CanAccessFrontDesk]

    @extend_schema(responses=NewBookingAlertSerializer)
    def post(self, request):
        serializer = AcknowledgeAlertRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            acknowledge_booking_alert(
                booking_id=serializer.validated_data["booking_id"],
                actor=request.user,
            )
        except ActionError as exc:
            logger.exception("Failed to acknowledge booking alert", exc_info=exc)
            return Response(
                {"detail": "Unable to acknowledge booking alert."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        alert = next(
            (
                row
                for row in new_booking_alerts()
                if row["booking_id"] == serializer.validated_data["booking_id"]
            ),
            None,
        )
        if alert is None:
            return Response(
                {"detail": "That alert has already closed."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(NewBookingAlertSerializer(alert).data)


@extend_schema(tags=["front desk"])
class BankTransferQueueView(APIView):
    permission_classes = [CanConfirmBankTransfer]

    @extend_schema(responses=BankQueueResponseSerializer)
    def get(self, request):
        items = bank_transfer_queue()
        status_filter = (request.query_params.get("status") or "").strip().lower()
        proof_filter = (request.query_params.get("proof") or "").strip().lower()
        if status_filter == "review":
            items = [item for item in items if item["requires_review"]]
        elif status_filter == "overdue":
            items = [item for item in items if item["overdue"]]
        elif status_filter == "pending":
            items = [item for item in items if not item["requires_review"] and not item["overdue"]]
        if proof_filter == "with":
            items = [item for item in items if item["proof_count"] > 0]
        elif proof_filter == "without":
            items = [item for item in items if item["proof_count"] == 0]
        return Response({"generated_at": timezone.now().isoformat(), "items": items})


@extend_schema(tags=["front desk"], request=DeskActionRequestSerializer)
class FrontDeskActionView(APIView):
    permission_classes = [CanAccessFrontDesk]

    @extend_schema(responses=DeskActionSerializer)
    def post(self, request):
        serializer = DeskActionRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            action = apply_action(
                entity_type=data["entity_type"],
                entity_id=data["entity_id"],
                action=data["action"],
                actor=request.user,
                request_id=getattr(request, "request_id", ""),
                bank_reference=data.get("bank_reference", ""),
                amount=data.get("amount"),
                request=request,
            )
        except ActionError:
            return Response(
                {"detail": "Unable to process the requested action."},
            logger.warning("Illegal transition in front desk action: %s", exc)
            return Response(
                {"detail": "Action cannot be applied in the current state."},
                status=status.HTTP_409_CONFLICT,
            )
            )
        except IllegalTransition:
            return Response(
                {"detail": "Action cannot be performed in the current state."},
                status=status.HTTP_409_CONFLICT,
            )
        return Response(DeskActionSerializer(action).data, status=status.HTTP_201_CREATED)


@extend_schema(tags=["front desk"])
class FrontDeskActivityView(APIView):
    permission_classes = [CanAccessFrontDesk]

    @extend_schema(
        parameters=[OpenApiParameter("limit", int, required=False)],
        responses=ActivityResponseSerializer,
    )
    def get(self, request):
        limit = min(100, max(1, int(request.query_params.get("limit", 30))))
        return Response({"results": recent_activity(limit)})


@extend_schema(tags=["front desk"])
class FrontDeskEscalateView(APIView):
    permission_classes = [CanAccessFrontDesk]

    @extend_schema(request=None, responses=EscalateResponseSerializer)
    def post(self, request):
        return Response({"escalated": escalate_overdue_items()})
