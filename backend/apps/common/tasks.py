from django.utils import timezone

from apps.common.models import WorkerHeartbeat
from apps.common.operations import emit_operational_alerts


def record_worker_heartbeat() -> bool:
    WorkerHeartbeat.objects.update_or_create(
        name="qcluster",
        defaults={"last_seen": timezone.now()},
    )
    return True


def check_operational_alerts() -> int:
    return len(emit_operational_alerts())
