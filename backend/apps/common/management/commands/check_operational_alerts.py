import json

from django.core.management.base import BaseCommand, CommandError

from apps.common.operations import collect_operational_alerts


class Command(BaseCommand):
    help = "Check pending payments, callbacks, refunds, and backup freshness."

    def add_arguments(self, parser):
        parser.add_argument("--backup-marker", default=None)

    def handle(self, *args, **options):
        alerts = collect_operational_alerts(backup_marker=options["backup_marker"])
        if not alerts:
            self.stdout.write(json.dumps({"status": "ok"}))
            return

        for alert in alerts:
            self.stderr.write(json.dumps(alert, sort_keys=True))
        raise CommandError(f"{len(alerts)} operational alert(s) require attention.")
