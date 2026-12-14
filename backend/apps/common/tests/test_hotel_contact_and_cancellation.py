"""Hotel contact and generated cancellation policy stay consistent.

The phone number and refund rules are hotel-supplied facts. The configurable
cancellation cutoff is generated from the same server policy for guest pages.
"""

from __future__ import annotations

from pathlib import Path

from django.conf import settings
from django.test import SimpleTestCase

from apps.bookings.models import Booking
from apps.common.models import HotelSetting

ROOT = Path(__file__).resolve().parents[4]


class HotelContactAndCancellationTests(SimpleTestCase):
    def test_backend_phone_and_cutoff_use_the_confirmed_values(self):
        self.assertEqual(settings.HOTEL["PHONE"], "0724724298")
        self.assertEqual(settings.HOTEL["PHONE_HREF"], "tel:+254724724298")
        self.assertEqual(settings.HOTEL["CANCELLATION_CUTOFF_HOURS"], 24)
        self.assertEqual(HotelSetting._meta.get_field("cancellation_cutoff_hours").default, 24)
        self.assertEqual(Booking._meta.get_field("cancellation_cutoff_hours").default, 24)

    def test_frontend_config_matches_the_backend_contact(self):
        hotelts = (ROOT / "frontend/src/config/hotel.ts").read_text(encoding="utf-8")
        self.assertIn("phoneDisplay: '0724724298'", hotelts)
        self.assertIn("phoneHref: 'tel:+254724724298'", hotelts)
        self.assertIn("whatsappNumber: '254724724298'", hotelts)

    def test_guest_cancellation_copy_uses_the_generated_policy(self):
        seed = (ROOT / "backend/apps/common/management/commands/seed_hotel.py").read_text(
            encoding="utf-8"
        )
        policy = (ROOT / "backend/apps/common/policies.py").read_text(encoding="utf-8")
        policy_serializer = (
            ROOT / "backend/apps/content/serializers.py"
        ).read_text(encoding="utf-8")
        translations = (ROOT / "frontend/src/i18n.ts").read_text(encoding="utf-8")
        self.assertIn("cancellation_policy(cutoff", seed)
        self.assertIn("cancellation_policy(cutoff_hours", policy)
        self.assertIn('instance.slug == "cancellation"', policy_serializer)
        self.assertIn("'booking.cancellationTerms'", translations)
        self.assertNotIn("Free cancellation up to 24 hours before arrival", translations)
