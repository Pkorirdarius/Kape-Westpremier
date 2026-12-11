from django.core.management.base import BaseCommand

from apps.bookings.models import Booking, BookingStatus


class Command(BaseCommand):
    help = "List overlapping paid bookings assigned to the same room."

    def handle(self, *args, **options):
        paid = Booking.objects.filter(
            status__in=[
                BookingStatus.PENDING_CONFIRMATION,
                BookingStatus.CONFIRMED,
            ],
            room__isnull=False,
        ).select_related("room").order_by("room_id", "checkin")
        found = 0
        rows = list(paid)
        for index, left in enumerate(rows):
            for right in rows[index + 1 :]:
                if left.room_id != right.room_id:
                    continue
                if left.checkin < right.checkout and right.checkin < left.checkout:
                    found += 1
                    self.stdout.write(
                        f"{left.reference} <-> {right.reference}: "
                        f"room {left.room.number}, "
                        f"{left.checkin}..{left.checkout} / "
                        f"{right.checkin}..{right.checkout}"
                    )
        if found == 0:
            self.stdout.write(self.style.SUCCESS("No overlapping paid bookings found."))
