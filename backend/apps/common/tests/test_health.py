from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.common.models import WorkerHeartbeat
from apps.common.tasks import record_worker_heartbeat

pytestmark = pytest.mark.django_db


def test_health_endpoint_reports_database_status():
    WorkerHeartbeat.objects.create(name="qcluster", last_seen=timezone.now())
    response = APIClient().get("/api/v1/health/")

    assert response.status_code == 200
    assert response.data["status"] == "ok"
    assert response.data["database"] is True
    assert response.data["queue_worker"] is True
    assert response.data["service"] == "west-premier-api"
    assert set(response.data) == {
        "status",
        "service",
        "database",
        "queue_worker",
        "time",
    }
    assert response["X-Request-ID"]


def test_request_id_is_echoed_when_safe():
    WorkerHeartbeat.objects.create(name="qcluster", last_seen=timezone.now())
    response = APIClient().get(
        "/api/v1/health/", HTTP_X_REQUEST_ID="web-abc_123"
    )

    assert response.status_code == 200
    assert response["X-Request-ID"] == "web-abc_123"


@pytest.mark.parametrize("heartbeat_age_seconds", [181, None])
def test_health_endpoint_degrades_when_worker_heartbeat_is_stale_or_missing(
    heartbeat_age_seconds,
):
    if heartbeat_age_seconds is not None:
        WorkerHeartbeat.objects.create(
            name="qcluster",
            last_seen=timezone.now() - timedelta(seconds=heartbeat_age_seconds),
        )

    response = APIClient().get("/api/v1/health/")

    assert response.status_code == 503
    assert response.data["status"] == "degraded"
    assert response.data["database"] is True
    assert response.data["queue_worker"] is False
    assert "secret" not in response.data


def test_record_worker_heartbeat_updates_the_single_worker_row():
    assert record_worker_heartbeat() is True
    heartbeat = WorkerHeartbeat.objects.get(name="qcluster")
    assert record_worker_heartbeat() is True
    assert WorkerHeartbeat.objects.count() == 1
    heartbeat.refresh_from_db()
    assert heartbeat.last_seen <= timezone.now()


def test_qcluster_heartbeat_is_scheduled_every_minute():
    from apps.common.management.commands.setup_schedules import SCHEDULES

    heartbeat = next(
        schedule for schedule in SCHEDULES
        if schedule["name"] == "Record qcluster heartbeat"
    )

    assert heartbeat["func"] == "apps.common.tasks.record_worker_heartbeat"
    assert heartbeat["schedule_type"] == "I"
    assert heartbeat["minutes"] == 1
