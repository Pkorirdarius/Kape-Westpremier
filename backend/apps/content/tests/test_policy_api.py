from __future__ import annotations

import pytest

from apps.common.models import HotelSetting
from apps.common.management.commands.seed_hotel import POLICY_PAGES
from apps.content.models import PolicyPage

pytestmark = pytest.mark.django_db


def make_policy(**overrides):
    values = {
        "slug": "privacy",
        "title_en": "Privacy notice",
        "title_sw": "Taarifa ya faragha",
        "body_en": "First paragraph.\n\nSecond paragraph.",
        "body_sw": "Aya ya kwanza.\n\nAya ya pili.",
        "version": "2026-11-draft",
        "active": True,
        "needs_confirmation": False,
    }
    values.update(overrides)
    return PolicyPage.objects.create(**values)


def test_public_policy_endpoint_returns_both_languages(api):
    make_policy()

    response = api.get("/api/v1/content/policies/privacy/")

    assert response.status_code == 200
    body = response.json()
    assert body["title_en"] == "Privacy notice"
    assert body["title_sw"] == "Taarifa ya faragha"
    assert body["body_en"].startswith("First paragraph.")
    assert body["version"] == "2026-11-draft"
    assert "needs_confirmation" not in body


def test_cancellation_policy_page_uses_current_hotel_cutoff(api):
    make_policy(
        slug="cancellation",
        title_en="Cancellation policy",
        title_sw="Sera ya kughairi",
        body_en="Stale policy body.",
        body_sw="Sera ya zamani.",
    )
    settings = HotelSetting.load()
    settings.cancellation_cutoff_hours = 36
    settings.save(update_fields=("cancellation_cutoff_hours",))

    response = api.get("/api/v1/content/policies/cancellation/")

    assert response.status_code == 200
    body = response.json()
    assert "36 hours before check-in" in body["body_en"]
    assert "saa 36 kabla ya kuingia" in body["body_sw"]
    assert "Stale policy body" not in body["body_en"]


def test_pending_approval_policy_is_hidden_from_guests(api):
    make_policy(needs_confirmation=True)

    assert api.get("/api/v1/content/policies/privacy/").status_code == 404


def test_unknown_policy_is_not_found(api):
    response = api.get("/api/v1/content/policies/cookies/")

    assert response.status_code == 404


def test_inactive_policy_is_not_public(api):
    make_policy(active=False)

    response = api.get("/api/v1/content/policies/privacy/")

    assert response.status_code == 404


def test_seed_includes_all_three_editable_policy_pages():
    assert [item["slug"] for item in POLICY_PAGES] == [
        "privacy",
        "terms",
        "cancellation",
    ]
    for item in POLICY_PAGES:
        assert item["title_en"]
        assert item["title_sw"]
        assert item["body_en"]
        assert item["body_sw"]
