from decimal import Decimal

from django.conf import settings
from django.db import models


def default_hotel_name() -> str:
    """Brand default kept in one place: the HOTEL settings dictionary."""

    return settings.HOTEL["NAME"]


class TimeStampedModel(models.Model):
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class HotelSetting(TimeStampedModel):
    """Single editable record for hotel-wide public settings.

    The hotel's ICT/marketing staff can change these values in Django admin
    without a code deployment. Every value ships as a placeholder flagged for
    confirmation by the hotel.
    """

    name = models.CharField(max_length=120, default=default_hotel_name)
    tagline = models.CharField(max_length=200, blank=True)
    address = models.CharField(
        max_length=255,
        blank=True,
        help_text="Needs hotel confirmation: sources disagree (Nairobi vs Kapenguria).",
    )
    town = models.CharField(
        max_length=120,
        blank=True,
        help_text="Needs hotel confirmation: do not launch until checked.",
    )
    county = models.CharField(
        max_length=120,
        blank=True,
        help_text="Needs hotel confirmation: do not launch until checked.",
    )
    country = models.CharField(max_length=120, default="Kenya")
    phone = models.CharField(
        max_length=40,
        blank=True,
        help_text="Needs hotel confirmation: replace with the hotel's real number.",
    )
    phone_href = models.CharField(max_length=60, blank=True)
    email = models.EmailField(
        blank=True,
        help_text="Needs hotel confirmation: replace with the hotel's real inbox.",
    )
    whatsapp = models.CharField(max_length=40, blank=True)
    map_query = models.CharField(
        max_length=255,
        blank=True,
        help_text="Needs hotel confirmation: pin the correct location on Google Maps.",
    )

    currency = models.CharField(max_length=3, default="KES")
    timezone = models.CharField(max_length=64, default="Africa/Nairobi")

    # Booking policy. Values are editable in admin and shown to guests.
    cancellation_cutoff_hours = models.PositiveSmallIntegerField(default=24)
    hold_ttl_minutes = models.PositiveSmallIntegerField(default=15)
    bank_transfer_hold_hours = models.PositiveSmallIntegerField(default=24)
    max_nights_per_booking = models.PositiveSmallIntegerField(default=30)
    frontdesk_target_minutes = models.PositiveSmallIntegerField(default=10)
    frontdesk_escalate_minutes = models.PositiveSmallIntegerField(default=10)
    frontdesk_undo_seconds = models.PositiveSmallIntegerField(default=10)

    tax_included = models.BooleanField(default=True)
    tax_rate_percent = models.DecimalField(
        max_digits=5, decimal_places=2, default=Decimal("16.00")
    )

    # Facility operating facts. Capacity is used by the availability service.
    restaurant_capacity = models.PositiveSmallIntegerField(default=80)
    restaurant_hours = models.CharField(max_length=80, default="6:30 AM – 10:00 PM")
    coffee_capacity = models.PositiveSmallIntegerField(default=100)
    coffee_hours = models.CharField(max_length=80, default="6:00 AM – 9:00 PM")
    conference_capacity = models.PositiveSmallIntegerField(default=100)
    conference_hours = models.CharField(max_length=80, default="6:00 AM – 9:00 PM")
    gym_capacity = models.PositiveSmallIntegerField(default=20)
    gym_hours = models.CharField(max_length=80, default="5:00 AM – 9:00 PM")
    gym_day_pass_price = models.DecimalField(
        max_digits=10, decimal_places=2, default=Decimal("500.00")
    )
    gym_monthly_price = models.DecimalField(
        max_digits=10, decimal_places=2, default=Decimal("3000.00")
    )
    conference_half_day_price = models.DecimalField(
        max_digits=10, decimal_places=2, default=Decimal("8000.00")
    )
    conference_full_day_price = models.DecimalField(
        max_digits=10, decimal_places=2, default=Decimal("15000.00")
    )
    conference_prices_confirmed = models.BooleanField(
        default=False,
        help_text=(
            "Only enable after the hotel confirms half-day and full-day hall "
            "prices. While false, prices are omitted from the public API and "
            "guests see 'Request a quotation'."
        ),
    )

    # Bank transfer details shown to guests. Never store card data.
    bank_name = models.CharField(max_length=120, blank=True)
    bank_account_name = models.CharField(max_length=120, blank=True)
    bank_account_number = models.CharField(max_length=60, blank=True)
    bank_branch = models.CharField(max_length=120, blank=True)
    bank_swift = models.CharField(max_length=40, blank=True)
    bank_instructions_en = models.TextField(
        blank=True,
        help_text="Guest-facing English bank transfer instructions.",
    )
    bank_instructions_sw = models.TextField(
        blank=True,
        help_text="Guest-facing Kiswahili bank transfer instructions.",
    )

    # Feature gates for unconfirmed marketing claims.
    claims_verified = models.BooleanField(
        default=False,
        help_text="When false, unverified claims (best-rate, airport ride, etc.) are hidden.",
    )
    google_reviews_enabled = models.BooleanField(default=False)
    dinner_plan_enabled = models.BooleanField(
        default=False,
        help_text=(
            "Legacy dinner, bed & breakfast rate. Keep disabled until the "
            "hotel confirms it is still sold; it is hidden from guest booking."
        ),
    )

    privacy_notice_url = models.CharField(max_length=255, blank=True)
    privacy_notice_version = models.CharField(max_length=40, blank=True)
    data_retention_months = models.PositiveSmallIntegerField(default=24)

    class Meta:
        verbose_name = "Hotel settings"
        verbose_name_plural = "Hotel settings"

    def __str__(self) -> str:
        return self.name

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    @classmethod
    def load(cls) -> "HotelSetting":
        record, _ = cls.objects.get_or_create(pk=1)
        return record

    @property
    def bank_transfer_configured(self) -> bool:
        from apps.payments.banking import get_bank_config
        return get_bank_config().configured

    def bank_transfer_instructions(self) -> dict[str, str]:
        return {
            "bank_name": (self.bank_name or "").strip(),
            "account_name": (self.bank_account_name or "").strip(),
            "account_number": (self.bank_account_number or "").strip(),
            "branch": (self.bank_branch or "").strip(),
            "swift": (self.bank_swift or "").strip(),
            "instructions_en": (self.bank_instructions_en or "").strip(),
            "instructions_sw": (self.bank_instructions_sw or "").strip(),
        }


class AuditLog(models.Model):
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="audit_logs",
    )
    action = models.CharField(max_length=100)
    entity_type = models.CharField(max_length=100, blank=True)
    entity_id = models.CharField(max_length=64, blank=True)
    metadata = models.JSONField(default=dict, blank=True)
    request_id = models.CharField(max_length=64, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["action", "-created_at"]),
            models.Index(fields=["entity_type", "entity_id"]),
        ]

    def __str__(self) -> str:
        return f"{self.action} at {self.created_at:%Y-%m-%d %H:%M:%S}"


class ConsentRecord(models.Model):
    """Immutable evidence of a guest consenting to a policy or marketing.

    Consent text is versioned through ``HotelSetting``/``PolicyPage``; the
    optional ``text_hash`` lets staff prove exactly which wording was shown
    without duplicating long policy bodies into every row.
    """

    class Scope(models.TextChoices):
        BOOKING_PRIVACY = "booking_privacy", "Booking privacy notice"
        NEWSLETTER = "newsletter", "Newsletter"
        CONTACT = "contact", "Contact message"
        ENQUIRY = "enquiry", "Facility enquiry"

    scope = models.CharField(
        max_length=32, choices=Scope.choices, db_index=True
    )
    subject = models.CharField(max_length=255, blank=True)
    reference = models.CharField(max_length=40, blank=True, db_index=True)
    language = models.CharField(max_length=2, default="en")
    policy_version = models.CharField(max_length=40, blank=True)
    policy_url = models.CharField(max_length=255, blank=True)
    text_hash = models.CharField(max_length=64, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["scope", "-created_at"]),
            models.Index(fields=["subject", "scope"]),
        ]

    def __str__(self) -> str:
        return f"{self.get_scope_display()} · {self.subject or self.reference}"


class WorkerHeartbeat(models.Model):
    name = models.CharField(max_length=32, primary_key=True)
    last_seen = models.DateTimeField(db_index=True)

    def __str__(self) -> str:
        return f"{self.name} heartbeat at {self.last_seen:%Y-%m-%d %H:%M:%S}"


class FormGuardEvent(models.Model):
    """One blocked public-form submission.

    Deliberately contains no personal data: only the form name, the reason the
    guard fired and when. Staff use the counts to spot false positives; the
    rows are safe to prune on a schedule.
    """

    class Reason(models.TextChoices):
        HONEYPOT = "honeypot", "Honeypot filled"
        TOO_FAST = "too_fast", "Submitted too fast"
        BAD_TIMESTAMP = "bad_timestamp", "Malformed timestamp"

    form = models.CharField(max_length=32, db_index=True)
    reason = models.CharField(max_length=20, choices=Reason.choices, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["form", "reason", "-created_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.form}: {self.get_reason_display()} at {self.created_at:%Y-%m-%d %H:%M}"
