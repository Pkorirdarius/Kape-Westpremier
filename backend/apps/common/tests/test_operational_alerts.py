from datetime import timedelta
from decimal import Decimal
import os

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError
from django.utils import timezone

from apps.common.operations import collect_operational_alerts
from apps.payments.models import Payment, PaymentWebhookEvent, Refund

pytestmark = pytest.mark.django_db


def _payment(**overrides):
    values = {
        "reference": "OPS-PAYMENT-1",
        "purpose": Payment.Purpose.ROOM_BOOKING,
        "amount": Decimal("1000.00"),
        "provider": Payment.Provider.MPESA,
        "status": Payment.Status.PENDING,
    }
    values.update(overrides)
    return Payment.objects.create(**values)


def test_operational_alerts_are_quiet_with_fresh_backup(tmp_path, settings):
    marker = tmp_path / "last-success"
    marker.write_text("backup completed", encoding="utf-8")

    assert collect_operational_alerts(backup_marker=str(marker)) == []


def test_operational_alerts_report_pending_callbacks_refunds_and_stale_backup(
    tmp_path,
):
    now = timezone.now()
    marker = tmp_path / "last-success"
    marker.write_text("old backup", encoding="utf-8")
    old_mtime = (now - timedelta(hours=27)).timestamp()
    os.utime(marker, (old_mtime, old_mtime))

    pending = _payment()
    Payment.objects.filter(pk=pending.pk).update(
        created_at=now - timedelta(minutes=16)
    )
    for index in range(5):
        PaymentWebhookEvent.objects.create(
            provider="mpesa",
            event_id=f"bad-{index}",
            signature_valid=False,
            error="Invalid callback",
        )
    settled = _payment(
        reference="OPS-PAYMENT-2",
        status=Payment.Status.SUCCEEDED,
    )
    Refund.objects.create(
        reference="OPS-REFUND-1",
        payment=settled,
        amount=Decimal("1000.00"),
        reason="Test refund",
        status=Refund.Status.FAILED,
    )

    alerts = collect_operational_alerts(now=now, backup_marker=str(marker))
    codes = {alert["code"] for alert in alerts}

    assert codes == {
        "payments_stuck_pending",
        "repeated_callback_failures",
        "refund_attention_required",
        "backup_stale",
    }
    assert next(row for row in alerts if row["code"] == "repeated_callback_failures")[
        "count"
    ] == 5


def test_operational_alert_command_exits_nonzero_for_unconfigured_backup(
    settings, capsys
):
    settings.BACKUP_HEARTBEAT_FILE = ""

    with pytest.raises(CommandError, match="operational alert"):
        call_command("check_operational_alerts")

    assert "backup_heartbeat_missing" in capsys.readouterr().err
