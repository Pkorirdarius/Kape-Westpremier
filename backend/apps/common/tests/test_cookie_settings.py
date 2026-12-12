"""Cookie policy must follow whether the staff frontend is same-site."""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[3]

PROBE = (
    "from django.conf import settings; "
    "print(settings.SESSION_COOKIE_SAMESITE, settings.SESSION_COOKIE_SECURE, "
    "settings.CSRF_COOKIE_SAMESITE, settings.CSRF_COOKIE_SECURE)"
)

COOKIE_KEYS = (
    "CORS_ALLOWED_ORIGINS",
    "CSRF_TRUSTED_ORIGINS",
    "SESSION_COOKIE_SAMESITE",
    "CSRF_COOKIE_SAMESITE",
)


def probe_settings(**overrides: str) -> str:
    env = os.environ.copy()
    env["DJANGO_SETTINGS_MODULE"] = "config.settings.staging"
    env["ALLOWED_HOSTS"] = "backend.example.test"
    for key in COOKIE_KEYS:
        env.pop(key, None)
    env.update(overrides)
    result = subprocess.run(  # noqa: S603 - fixed interpreter and local settings probe
        [sys.executable, "-c", PROBE],
        cwd=BACKEND_ROOT,
        env=env,
        capture_output=True,
        text=True,
        check=True,
    )
    return result.stdout.strip().splitlines()[-1]


def test_same_site_deployments_keep_lax_cookies() -> None:
    assert probe_settings() == "Lax False Lax False"


def test_cross_site_deployments_use_secure_none_cookies() -> None:
    origin = "https://frontend.example.test"
    assert probe_settings(
        CORS_ALLOWED_ORIGINS=origin,
        CSRF_TRUSTED_ORIGINS=origin,
    ) == "None True None True"
