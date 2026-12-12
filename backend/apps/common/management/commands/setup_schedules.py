"""Install the recurring hotel background jobs.

Run once after deploy:

    python manage.py setup_schedules

The jobs use the django-q2 ORM broker so no Redis instance is required.
"""

from __future__ import annotations

from django.core.management.base import BaseCommand
from django.utils import timezone

try:
    from django_q.models import Schedule
except ImportError:  # pragma: no cover - django-q2 is a hard dependency
    Schedule = None


SCHEDULES = [
    {
        "name": "Check payment and backup health",
        "func": "apps.common.tasks.check_operational_alerts",
        "schedule_type": "I",
        "minutes": 5,
    },
    {
        "name": "Record qcluster heartbeat",
        "func": "apps.common.tasks.record_worker_heartbeat",
        "schedule_type": "I",
        "minutes": 1,
    },
    {
        "name": "expire-stale-holds",
        "func": "apps.bookings.services.bookings.expire_stale_holds",
        "schedule_type": "I",
        "minutes": 1,
    },
    {
        "name": "release-rooms-after-checkout",
        "func": "apps.rooms.room_release.release_due_rooms",
        "schedule_type": "I",
        "minutes": 5,
    },
    {
        "name": "Remind guests about bank transfer expiry",
        "func": "apps.payments.bank_transfer.send_bank_transfer_reminders",
        "schedule_type": "I",
        "minutes": 30,
    },
    {
        "name": "Expire pending bank transfers",
        "func": "apps.payments.bank_transfer.expire_bank_transfer_payments",
        "schedule_type": "I",
        "minutes": 5,
    },
    {
        "name": "Escalate overdue front desk items",
        "func": "apps.frontdesk.services.escalate_overdue_items",
        "schedule_type": "I",
        "minutes": 1,
    },
    {
        "name": "Query stale M-Pesa STK payments",
        "func": "apps.payments.mpesa.query_stale_mpesa_payments",
        "schedule_type": "I",
        "minutes": 2,
    },
    {
        "name": "Verify stale hosted card payments",
        "func": "apps.payments.card.query_stale_card_payments",
        "schedule_type": "I",
        "minutes": 2,
    },
    {
        "name": "Send tomorrow's arrival reminders",
        "func": "apps.notifications.reminders.send_arrival_reminders",
        "schedule_type": "D",
    },
    {
        "name": "Send tomorrow's table and conference reminders",
        "func": "apps.notifications.reminders.send_facility_reminders",
        "schedule_type": "D",
    },
]


class Command(BaseCommand):
    help = "Create or update the recurring django-q2 schedules."

    def handle(self, *args, **options):
        if Schedule is None:
            self.stderr.write("django-q2 is not installed.")
            return

        for item in SCHEDULES:
            schedule, created = Schedule.objects.update_or_create(
                name=item["name"],
                defaults={
                    "func": item["func"],
                    "schedule_type": item["schedule_type"],
                    "minutes": item.get("minutes"),
                    "repeats": -1,
                    "next_run": timezone.now(),
                },
            )
            state = "created" if created else "updated"
            self.stdout.write(f"{state}: {schedule.name} ({schedule.func})")

        self.stdout.write(
            self.style.SUCCESS(
                "Schedules installed. Run `python manage.py qcluster` to process jobs."
            )
        )
