from __future__ import annotations

import os
from datetime import date, timedelta
from urllib.parse import urlparse
from uuid import uuid4

from locust import HttpUser, between, events, task


def _validate_target(host: str) -> None:
    parsed = urlparse(host)
    hostname = (parsed.hostname or "").lower()
    environment = os.getenv("LOAD_TEST_ENV", "")
    if "production" in hostname:
        raise RuntimeError("Load tests are forbidden against production hosts.")
    if hostname in {"localhost", "127.0.0.1", "::1"}:
        if environment != "local":
            raise RuntimeError("Set LOAD_TEST_ENV=local for a local target.")
        return
    if environment != "staging" or (
        "staging" not in hostname and not hostname.endswith(".test")
    ):
        raise RuntimeError("Remote load tests require LOAD_TEST_ENV=staging.")


@events.test_start.add_listener
def enforce_nonproduction_target(environment, **_kwargs) -> None:
    _validate_target(environment.host or "")


class BookingSmokeUser(HttpUser):
    wait_time = between(1, 3)

    def on_start(self) -> None:
        self.checkin = date.today() + timedelta(days=30)
        self.checkout = self.checkin + timedelta(days=1)
        self.quote_payload = {
            "room_type": "superior",
            "meal_plan": "breakfast",
            "checkin": self.checkin.isoformat(),
            "checkout": self.checkout.isoformat(),
            "guests": 1,
        }
        self.created_booking = False

    @task(5)
    def availability(self) -> None:
        with self.client.get(
            "/api/v1/bookings/availability/",
            params={
                "checkin": self.quote_payload["checkin"],
                "checkout": self.quote_payload["checkout"],
                "guests": 1,
            },
            name="/api/v1/bookings/availability/",
            catch_response=True,
        ) as response:
            if not response.ok:
                response.failure(f"Availability returned {response.status_code}")

    @task(3)
    def get_quote(self) -> None:
        with self.client.post(
            "/api/v1/bookings/quote/",
            json=self.quote_payload,
            name="/api/v1/bookings/quote/",
            catch_response=True,
        ) as response:
            if not response.ok:
                response.failure(f"Quote returned {response.status_code}")

    @task(1)
    def create_sandbox_hold(self) -> None:
        if self.created_booking:
            return
        token = uuid4().hex[:12]
        with self.client.post(
            "/api/v1/bookings/",
            json={
                "quote": self.quote_payload,
                "first_name": "Load",
                "last_name": "Test",
                "email": f"load-{token}@example.test",
                "phone": "0712345678",
                "language": "en",
                "consent_privacy": True,
            },
            name="/api/v1/bookings/ (sandbox hold)",
            catch_response=True,
        ) as response:
            if response.status_code == 201:
                self.created_booking = True
            elif response.status_code not in {409, 429}:
                response.failure(f"Unexpected booking response: {response.status_code}")

    @task(1)
    def reject_invalid_callback(self) -> None:
        response = self.client.post(
            "/api/v1/payments/webhooks/mpesa/",
            json={"Body": {"stkCallback": {}}},
            name="/api/v1/payments/webhooks/mpesa/ (invalid callback)",
        )
        if response.status_code not in {400, 401, 403, 429}:
            response.failure(f"Unexpected callback response: {response.status_code}")
