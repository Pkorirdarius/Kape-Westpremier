import uuid
from decimal import Decimal

from django.db import models
from django.db.models import Q

from apps.common.models import TimeStampedModel
from .banking import proof_upload_path


class Payment(TimeStampedModel):
    class Purpose(models.TextChoices):
        ROOM_BOOKING = "room_booking", "Room booking"
        GYM_DAY_PASS = "gym_day_pass", "Gym day pass"

    class Provider(models.TextChoices):
        MPESA = "mpesa", "M-Pesa"
        CARD = "card", "Card"
        BANK_TRANSFER = "bank_transfer", "Bank transfer"

    class Status(models.TextChoices):
        INITIATED = "initiated", "Initiated"
        PENDING = "pending", "Pending"
        SUCCEEDED = "succeeded", "Succeeded"
        FAILED = "failed", "Failed"
        CANCELLED = "cancelled", "Cancelled"
        EXPIRED = "expired", "Expired"
        REFUNDED = "refunded", "Refunded"
        PARTIALLY_REFUNDED = "partially_refunded", "Partially refunded"

    reference = models.CharField(max_length=24, unique=True, db_index=True)
    # Unguessable public reference for new integrations. The short `reference`
    # stays for existing guest links and bank instructions.
    public_id = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    purpose = models.CharField(max_length=24, choices=Purpose.choices)
    booking = models.ForeignKey(
        "bookings.Booking",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="payments",
    )
    gym_pass = models.ForeignKey(
        "facilities.GymDayPass",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="payments",
    )
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=3, default="KES")
    provider = models.CharField(max_length=24, choices=Provider.choices)
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.INITIATED, db_index=True
    )
    phone = models.CharField(max_length=32, blank=True)
    provider_reference = models.CharField(max_length=120, blank=True, db_index=True)
    checkout_request_id = models.CharField(max_length=120, blank=True, db_index=True)
    merchant_request_id = models.CharField(max_length=120, blank=True)
    idempotency_key = models.CharField(
        max_length=80, unique=True, null=True, blank=True
    )
    failure_code = models.CharField(max_length=40, blank=True)
    failure_message = models.CharField(max_length=255, blank=True)
    raw_request = models.JSONField(default=dict, blank=True)
    raw_response = models.JSONField(default=dict, blank=True)
    redirect_url = models.URLField(max_length=500, blank=True)
    requires_review = models.BooleanField(
        default=False,
        help_text="Set when money arrived after the booking or day pass was no longer payable.",
    )
    review_reason = models.CharField(max_length=255, blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)
    refunded_at = models.DateTimeField(null=True, blank=True)
    # STK Query fallback bookkeeping. Operational fields only: they never
    # influence the amount or the authoritative provider status.
    query_attempts = models.PositiveIntegerField(default=0)
    last_queried_at = models.DateTimeField(null=True, blank=True)
    bank_reminder_sent_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ("-created_at",)
        indexes = [
            models.Index(fields=["booking", "status"]),
            models.Index(fields=["provider", "provider_reference"]),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=("provider", "provider_reference"),
                condition=~Q(provider_reference=""),
                name="unique_payment_provider_reference",
            )
        ]

    def __str__(self) -> str:
        return f"{self.reference}  {self.get_provider_display()}  {self.status}"

    @property
    def is_successful(self) -> bool:
        return self.status in (
            self.Status.SUCCEEDED,
            self.Status.PARTIALLY_REFUNDED,
        )


class Refund(TimeStampedModel):
    """A server-calculated return of money to a guest.

    Refunds never mutate `Payment.amount`; the payment keeps the original
    settled amount and the refund history explains how much was returned.
    """

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        SUCCEEDED = "succeeded", "Succeeded"
        FAILED = "failed", "Failed"

    public_id = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    reference = models.CharField(max_length=24, unique=True, db_index=True)
    payment = models.ForeignKey(
        Payment, on_delete=models.PROTECT, related_name="refunds"
    )
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=3, default="KES")
    reason = models.CharField(max_length=255)
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.PENDING, db_index=True
    )
    provider_reference = models.CharField(max_length=120, blank=True)
    idempotency_key = models.CharField(
        max_length=80, unique=True, null=True, blank=True
    )
    initiated_by = models.ForeignKey(
        "accounts.User",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="refunds_initiated",
    )
    failure_message = models.CharField(max_length=255, blank=True)
    raw_response = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ("-created_at",)

    def __str__(self) -> str:
        return f"{self.reference}  {self.amount} {self.currency}  {self.status}"


class PaymentEvent(models.Model):
    """Append-only financial audit log.

    Every payment transition, refund, manual confirmation, price override and
    security-relevant callback is written here. Records are immutable by design:
    corrections are new events, never edits or deletions of earlier ones.
    """

    class EventType(models.TextChoices):
        INITIATED = "initiated", "Payment initiated"
        STATUS_TRANSITION = "status_transition", "Status transition"
        REFUND = "refund", "Refund"
        MANUAL_CONFIRMATION = "manual_confirmation", "Manual confirmation"
        PRICE_OVERRIDE = "price_override", "Price override"
        WEBHOOK = "webhook", "Webhook"
        SECURITY_EVENT = "security_event", "Security event"

    payment = models.ForeignKey(
        Payment,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="events",
    )
    event_type = models.CharField(max_length=32, choices=EventType.choices, db_index=True)
    from_status = models.CharField(max_length=24, blank=True)
    to_status = models.CharField(max_length=24, blank=True)
    reason = models.CharField(max_length=255, blank=True)
    actor = models.ForeignKey(
        "accounts.User",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="payment_events",
    )
    metadata = models.JSONField(default=dict, blank=True)
    request_id = models.CharField(max_length=64, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("created_at", "id")
        indexes = [
            models.Index(fields=["payment", "event_type"]),
            models.Index(fields=["event_type", "created_at"]),
        ]

    def __str__(self) -> str:
        target = self.payment.reference if self.payment_id else "unlinked"
        return f"{self.event_type} · {target} · {self.created_at:%Y-%m-%d %H:%M}"


class PaymentWebhookEvent(models.Model):
    provider = models.CharField(max_length=24)
    event_id = models.CharField(max_length=160)
    signature_valid = models.BooleanField(default=False)
    payload = models.JSONField(default=dict)
    processed = models.BooleanField(default=False)
    error = models.TextField(blank=True)
    received_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-received_at",)
        constraints = [
            models.UniqueConstraint(
                fields=("provider", "event_id"), name="unique_webhook_event"
            )
        ]

    def __str__(self) -> str:
        return f"{self.provider}:{self.event_id}"


class BankTransferProof(TimeStampedModel):
    """Guest-uploaded proof of payment. Upload never confirms a payment."""

    payment = models.ForeignKey(
        Payment, on_delete=models.PROTECT, related_name="bank_proofs"
    )
    file = models.FileField(upload_to=proof_upload_path)
    original_name = models.CharField(max_length=255, blank=True)
    content_type = models.CharField(max_length=100, blank=True)
    size_bytes = models.PositiveIntegerField(default=0)
    sha256 = models.CharField(max_length=64, blank=True)
    note = models.CharField(max_length=255, blank=True)

    class Meta:
        ordering = ("-created_at",)

    def __str__(self) -> str:
        return f"Proof for {self.payment.reference}"
