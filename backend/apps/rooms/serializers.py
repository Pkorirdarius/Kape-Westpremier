from datetime import datetime

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.common.serializers import KesField
from .room_release import current_room_booking, room_release_at

from .models import Room, RoomBlock, RoomType


class RoomTypePublicSerializer(serializers.ModelSerializer):
    from_price = KesField(read_only=True, allow_null=True)
    name = serializers.CharField(source="name_en", read_only=True)
    description = serializers.CharField(source="description_en", read_only=True)

    class Meta:
        model = RoomType
        fields = (
            "slug",
            "name",
            "name_en",
            "name_sw",
            "description",
            "description_en",
            "description_sw",
            "sleeps",
            "size_sqm",
            "bed_en",
            "bed_sw",
            "image",
            "images",
            "amenities",
            "highlights",
            "from_price",
            "needs_confirmation",
        )


class RoomTypeDetailSerializer(RoomTypePublicSerializer):
    rate_plans = serializers.SerializerMethodField()

    class Meta(RoomTypePublicSerializer.Meta):
        fields = RoomTypePublicSerializer.Meta.fields + ("rate_plans",)

    def get_rate_plans(self, obj) -> list[dict]:
        from apps.rates.serializers import RatePlanPublicSerializer

        return RatePlanPublicSerializer(
            obj.rate_plans.filter(active=True), many=True
        ).data


class RoomTypeStaffSerializer(serializers.ModelSerializer):
    from_price = KesField(read_only=True, allow_null=True)

    class Meta:
        model = RoomType
        fields = (
            "id",
            "slug",
            "name_en",
            "name_sw",
            "description_en",
            "description_sw",
            "sleeps",
            "size_sqm",
            "bed_en",
            "bed_sw",
            "total_rooms",
            "website_allotment",
            "image",
            "images",
            "amenities",
            "highlights",
            "sort_order",
            "active",
            "needs_confirmation",
            "from_price",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "from_price", "created_at", "updated_at")


class RoomStaffSerializer(serializers.ModelSerializer):
    room_type = serializers.SlugRelatedField(slug_field="slug", read_only=True)
    room_type_name = serializers.CharField(source="room_type.name_en", read_only=True)
    booking_reference = serializers.SerializerMethodField()
    expected_release_at = serializers.SerializerMethodField()
    checked_out_at = serializers.SerializerMethodField()
    hold_reason = serializers.SerializerMethodField()
    release_alert = serializers.SerializerMethodField()

    def _booking(self, obj):
        return current_room_booking(obj)

    def get_booking_reference(self, obj) -> str:
        booking = self._booking(obj)
        return booking.reference if booking else ""

    @extend_schema_field(serializers.DateTimeField(allow_null=True))
    def get_expected_release_at(self, obj) -> datetime | None:
        booking = self._booking(obj)
        return room_release_at(booking) if booking else None

    @extend_schema_field(serializers.DateTimeField(allow_null=True))
    def get_checked_out_at(self, obj) -> datetime | None:
        booking = self._booking(obj)
        return booking.checked_out_at if booking else None

    def get_hold_reason(self, obj) -> str:
        booking = self._booking(obj)
        return booking.room_hold_reason if booking else ""

    @extend_schema_field(serializers.BooleanField())
    def get_release_alert(self, obj) -> bool:
        booking = self._booking(obj)
        return bool(booking and booking.room_release_alerted_at)

    class Meta:
        model = Room
        fields = (
            "id",
            "number",
            "room_type",
            "room_type_name",
            "status",
            "booking_reference",
            "expected_release_at",
            "checked_out_at",
            "hold_reason",
            "release_alert",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "number",
            "room_type",
            "room_type_name",
            "booking_reference",
            "expected_release_at",
            "checked_out_at",
            "hold_reason",
            "release_alert",
            "updated_at",
        )


class RoomStatusSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=Room.Status.choices)


class RoomHoldSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=200, allow_blank=False)
    expected_release_at = serializers.DateTimeField()


class RoomBlockSerializer(serializers.ModelSerializer):
    room_type = serializers.SlugRelatedField(
        slug_field="slug", queryset=RoomType.objects.all()
    )

    class Meta:
        model = RoomBlock
        fields = (
            "id",
            "room_type",
            "start_date",
            "end_date",
            "quantity",
            "reason",
            "created_at",
        )
        read_only_fields = ("id", "created_at")

    def validate(self, attrs):
        instance = getattr(self, "instance", None)
        room_type = attrs.get("room_type") or getattr(instance, "room_type", None)
        start = attrs.get("start_date") or getattr(instance, "start_date", None)
        end = attrs.get("end_date") or getattr(instance, "end_date", None)
        quantity = attrs.get("quantity") or getattr(instance, "quantity", 1)
        if start and end and end <= start:
            raise serializers.ValidationError(
                {"end_date": "End date must be after start date."}
            )
        if room_type and quantity > room_type.total_rooms:
            raise serializers.ValidationError(
                {"quantity": "Cannot block more rooms than the room type has."}
            )
        return attrs
