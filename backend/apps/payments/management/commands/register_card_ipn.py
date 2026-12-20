"""Register the card gateway IPN URL once and print the id for CARD_IPN_ID.

Run this after setting CARD_BASE_URL, CARD_CONSUMER_KEY, CARD_CONSUMER_SECRET,
CARD_CALLBACK_URL and CARD_CALLBACK_SECRET. It makes one gateway call and never
prints credentials. The registered URL contains no secret: the gateway's HMAC
signature header authenticates the IPN. Register the same plain URL in the
gateway dashboard; this command returns the IPN id used on order requests.
"""

from __future__ import annotations

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from apps.payments.providers.base import PaymentProviderError
from apps.payments.providers.pesapal import PesapalProvider


class Command(BaseCommand):
    help = "Register the hosted card IPN URL and print the returned IPN id."

    def handle(self, *args, **options):
        if settings.CARD_GATEWAY.strip().lower() != "pesapal":
            raise CommandError("Set CARD_GATEWAY=pesapal before registering an IPN.")
        url = settings.CARD_CALLBACK_URL.rstrip("/")
        if not settings.CARD_CALLBACK_SECRET:
            raise CommandError("CARD_CALLBACK_SECRET must be set before registration.")
        try:
            ipn_id = PesapalProvider().register_ipn_url()
        except PaymentProviderError as exc:
            raise CommandError(
                f"The card gateway could not register the IPN ({exc})."
            ) from exc
        self.stdout.write(
            self.style.SUCCESS(
                f"IPN registered for {url}/. Set CARD_IPN_ID={ipn_id}"
            )
        )
