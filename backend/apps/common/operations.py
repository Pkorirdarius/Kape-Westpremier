from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone as datetime_timezone
from pathlib import Path

from django.conf import settings
from django.utils import timezone

logger = logging.getLogger(__name__)


def collect_operational_alerts(*, now=None, backup_marker: str | None = None) -> list[dict]:
    from django.db.models import Q

    from apps.payments.models import Payment, PaymentWebhookEvent, Refund

    now = now or timezone.now()
    alerts = []

    stuck_pending = Payment.objects.filter(status=Payment.Status.PENDING).filter(
        Q(booking__hold_expires_at__lte=now)
        | Q(
            booking__isnull=True,
            created_at__lt=now - timedelta(minutes=15),
        )
    ).count()
    if stuck_pending:
        alerts.append({"code": "payments_stuck_pending", "count": stuck_pending})

    callback_window = now - timedelta(minutes=5)
    failed_callbacks = PaymentWebhookEvent.objects.filter(
        received_at__gte=callback_window
    ).filter(Q(signature_valid=False) | ~Q(error="")).count()
    if failed_callbacks >= 5:
        alerts.append(
            {
                "code": "repeated_callback_failures",
                "count": failed_callbacks,
                "window_minutes": 5,
            }
        )

    failed_refunds = Refund.objects.filter(status=Refund.Status.FAILED).count()
    stuck_refunds = Refund.objects.filter(
        status=Refund.Status.PENDING,
        created_at__lt=now - timedelta(hours=24),
    ).count()
    if failed_refunds or stuck_refunds:
        alerts.append(
            {
                "code": "refund_attention_required",
                "failed": failed_refunds,
                "pending_over_24h": stuck_refunds,
            }
        )

    marker_value = (
        backup_marker
        if backup_marker is not None
        else getattr(settings, "BACKUP_HEARTBEAT_FILE", "")
    )
    marker = Path(marker_value) if marker_value else None
    if marker is None or not marker.is_file():
        alerts.append({"code": "backup_heartbeat_missing", "count": 1})
    else:
        last_backup = datetime.fromtimestamp(
            marker.stat().st_mtime, tz=datetime_timezone.utc
        )
        if last_backup < now - timedelta(hours=26):
            alerts.append({"code": "backup_stale", "count": 1})

    return alerts


def emit_operational_alerts() -> list[dict]:
    alerts = collect_operational_alerts()
    for alert in alerts:
        logger.error("Hotel operations alert", extra={"operations_alert": alert})
    return alerts
