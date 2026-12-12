from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from apps.accounts.permissions import CanManageBookings, CanManageInventory
from apps.bookings.services.availability import available_rooms

from .models import Room, RoomBlock, RoomType
from .serializers import (
    RoomBlockSerializer,
    RoomStaffSerializer,
    RoomStatusSerializer,
    RoomHoldSerializer,
    RoomTypeStaffSerializer,
)
from .room_release import (
    RoomActionError,
    mark_room_checked_out,
    place_room_hold,
    set_room_status,
)


@extend_schema(tags=["staff rooms"])
class RoomTypeViewSet(viewsets.ModelViewSet):
    permission_classes = [CanManageInventory]
    serializer_class = RoomTypeStaffSerializer
    queryset = RoomType.objects.all().order_by("sort_order", "name_en")
    lookup_field = "slug"
    filterset_fields = ("active",)
    search_fields = ("name_en", "slug")

    @extend_schema(responses={200: None})
    @action(detail=True, methods=["get"], url_path="availability")
    def availability(self, request, slug=None):
        room_type = self.get_object()
        checkin = request.query_params.get("checkin")
        checkout = request.query_params.get("checkout")
        if not checkin or not checkout:
            return Response(
                {"detail": "Provide checkin and checkout dates."}, status=400
            )
        from datetime import date as date_cls

        try:
            checkin_date = date_cls.fromisoformat(checkin)
            checkout_date = date_cls.fromisoformat(checkout)
        except ValueError:
            return Response({"detail": "Use ISO dates (YYYY-MM-DD)."}, status=400)
        return Response(
            {
                "room_type": room_type.slug,
                "checkin": checkin_date,
                "checkout": checkout_date,
                "available_rooms": available_rooms(
                    room_type, checkin_date, checkout_date
                ),
                "online_inventory": room_type.online_inventory,
            }
        )


@extend_schema(tags=["staff rooms"])
class RoomViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Numbered rooms and the front desk's free/occupied view of them."""

    permission_classes = [CanManageBookings]
    serializer_class = RoomStaffSerializer
    queryset = Room.objects.select_related("room_type").all()
    filterset_fields = ("room_type", "status")
    ordering_fields = ("number", "status")
    # Ten physical rooms fit in one screen; front desk should not page through
    # them while checking house status.
    pagination_class = None

    @extend_schema(request=RoomStatusSerializer, responses=RoomStaffSerializer)
    @action(detail=True, methods=["patch"], url_path="status")
    def status(self, request, pk=None):
        room = self.get_object()
        serializer = RoomStatusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        room = set_room_status(
            room.pk,
            serializer.validated_data["status"],
            actor=request.user,
            request=request,
        )
        return Response(RoomStaffSerializer(room).data)

    @extend_schema(request=None, responses=RoomStaffSerializer)
    @action(detail=True, methods=["post"], url_path="check-out")
    def check_out(self, request, pk=None):
        room = self.get_object()
        try:
            mark_room_checked_out(room.pk, actor=request.user, request=request)
        except RoomActionError as exc:
            raise ValidationError({"detail": exc.public_message}) from exc
        room.refresh_from_db()
        return Response(RoomStaffSerializer(room).data)

    @extend_schema(request=RoomHoldSerializer, responses=RoomStaffSerializer)
    @action(detail=True, methods=["post"], url_path="hold")
    def hold(self, request, pk=None):
        room = self.get_object()
        serializer = RoomHoldSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            place_room_hold(
                room.pk,
                reason=serializer.validated_data["reason"],
                expected_release_at=serializer.validated_data["expected_release_at"],
                actor=request.user,
                request=request,
            )
        except RoomActionError as exc:
            raise ValidationError({"detail": exc.public_message}) from exc
        room.refresh_from_db()
        return Response(RoomStaffSerializer(room).data)


@extend_schema(tags=["staff rooms"])
class RoomBlockViewSet(viewsets.ModelViewSet):
    permission_classes = [CanManageInventory]
    serializer_class = RoomBlockSerializer
    queryset = RoomBlock.objects.select_related("room_type").all()
    filterset_fields = ("room_type",)
    ordering_fields = ("start_date", "end_date", "created_at")

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)
