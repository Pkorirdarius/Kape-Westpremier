"""Base settings shared by every hotel environment."""

from pathlib import Path

import environ

# backend/config/settings/base.py -> backend/config/settings -> backend -> repo root
BASE_DIR = Path(__file__).resolve().parent.parent.parent
REPO_ROOT = BASE_DIR.parent

env = environ.Env(
    DEBUG=(bool, False),
    USE_SQLITE=(bool, False),
    ALLOWED_HOSTS=(list, ["localhost", "127.0.0.1"]),
    SECURE_SSL_REDIRECT=(bool, True),
    SECURE_HSTS_SECONDS=(int, 0),
    SESSION_COOKIE_SECURE=(bool, True),
    CSRF_COOKIE_SECURE=(bool, True),
    CORS_ALLOWED_ORIGINS=(list, []),
    CORS_ALLOWED_ORIGIN_REGEXES=(list, []),
    CSRF_TRUSTED_ORIGINS=(list, []),
    SESSION_COOKIE_SAMESITE=(str, ""),
    CSRF_COOKIE_SAMESITE=(str, ""),
    ALLOW_DEMO_USERS=(bool, False),
    FORM_MIN_SUBMIT_SECONDS=(int, 2),
    THROTTLE_BROWSE=(str, "1200/hour"),
    THROTTLE_BOOKING=(str, "20/hour"),
    THROTTLE_HOLD=(str, "40/hour"),
    THROTTLE_ENQUIRY=(str, "10/hour"),
    THROTTLE_NEWSLETTER=(str, "10/hour"),
    THROTTLE_LOOKUP=(str, "30/hour"),
    THROTTLE_PAYMENT=(str, "30/hour"),
    THROTTLE_WEBHOOK=(str, "120/min"),
    THROTTLE_LOGIN=(str, "10/min"),
    LOG_FORMAT=(str, "text"),
    SENTRY_DSN=(str, ""),
    SENTRY_RELEASE=(str, ""),
    SENTRY_ENVIRONMENT=(str, ""),
    BACKUP_HEARTBEAT_FILE=(str, ""),
    ROOM_RELEASE_TIME=(str, "16:00"),
    ROOM_RELEASE_DAY_OFFSET=(int, 1),
    ROOM_HOLD_BLOCKS_ONLINE_AVAILABILITY=(bool, True),
    AUTO_RELEASE_WITHOUT_CHECKOUT=(bool, False),
    HOTEL_TIMEZONE=(str, "Africa/Nairobi"),
    CHECKIN_TIME=(str, ""),
    CHECKOUT_TIME=(str, ""),
)

for candidate in (REPO_ROOT / ".env", BASE_DIR / ".env"):
    if candidate.exists():
        environ.Env.read_env(str(candidate))
        break

SECRET_KEY = env("SECRET_KEY", default="insecure-dev-key-not-for-production")
DEBUG = env("DEBUG")
ALLOWED_HOSTS = env("ALLOWED_HOSTS")

# Off everywhere unless a developer explicitly opts in. `seed_hotel
# --demo-users` refuses to run while this is false, and production forces it
# back to false regardless of the environment.
ALLOW_DEMO_USERS = env("ALLOW_DEMO_USERS")

# Minimum time a real guest needs between rendering and submitting a public
# form. Bots that submit instantly are given a generic success with no writes.
FORM_MIN_SUBMIT_SECONDS = env("FORM_MIN_SUBMIT_SECONDS")

SITE_URL = env("SITE_URL", default="http://localhost:5173")
API_BASE_URL = env("API_BASE_URL", default="http://localhost:8000")

# ---------------------------------------------------------------------------
# Hotel business settings - safe defaults, all overridable in admin
# ---------------------------------------------------------------------------
# Brand-neutral environment names (HOTEL_*): the hotel may rename the brand
# later, so no env var or setting may carry a brand-specific prefix. The
# values below are launch placeholders confirmed for this repo; contact and
# location details are flagged "needs hotel confirmation" (see
# docs/LAUNCH-CHECKLIST.md).
HOTEL = {
    "NAME": env("HOTEL_NAME", default="West Premier Hotel"),
    "SHORT_NAME": env("HOTEL_SHORT_NAME", default="West Premier"),
    "LEGAL_NAME": env("HOTEL_LEGAL_NAME", default="West Premier Hotel Ltd"),
    "TOWN": env("HOTEL_TOWN", default="Kapenguria"),
    "COUNTY": env("HOTEL_COUNTY", default="West Pokot"),
    "COUNTRY": env("HOTEL_COUNTRY", default="Kenya"),
    "CURRENCY": "KES",
    "PHONE": env("HOTEL_PHONE", default="0724724298"),
    "PHONE_HREF": env("HOTEL_PHONE_HREF", default="tel:+254724724298"),
    "EMAIL": env("HOTEL_EMAIL", default="stay@westpremierhotel.co.ke"),
    "ADDRESS": env("HOTEL_ADDRESS", default="Kapenguria, West Pokot, Kenya"),
    "MAP_QUERY": env("HOTEL_MAP_QUERY", default="Westlands,Kapenguria,Kenya"),
    # Values below are launch placeholders and must be confirmed by the hotel.
    "CANCELLATION_CUTOFF_HOURS": env.int(
        "HOTEL_CANCELLATION_CUTOFF_HOURS", default=24
    ),
    "HOLD_TTL_MINUTES": env.int("HOTEL_HOLD_TTL_MINUTES", default=15),
    "FRONTDESK_TARGET_MINUTES": env.int("HOTEL_FRONTDESK_TARGET_MINUTES", default=10),
    "FRONTDESK_ESCALATE_MINUTES": env.int(
        "HOTEL_FRONTDESK_ESCALATE_MINUTES", default=8
    ),
    "CLAIMS_VERIFIED": env.bool("HOTEL_CLAIMS_VERIFIED", default=False),
    "GOOGLE_REVIEWS_ENABLED": env.bool("HOTEL_GOOGLE_REVIEWS_ENABLED", default=False),
}

# Values that are public placeholders, not confirmed hotel facts. Production
# refuses to start while any of these are still in use; see
# apps/common/production.py and docs/LAUNCH-CHECKLIST.md.
HOTEL_PLACEHOLDERS = {
    "PHONE": "+254 20 765 4321",
    "PHONE_HREF": "tel:+254207654321",
    "EMAIL": "stay@westpremierhotel.co.ke",
    "ADDRESS": "Kapenguria, West Pokot, Kenya",
    "MAP_QUERY": "Westlands,Kapenguria,Kenya",
}


def _email_on_hotel_domain(local_part: str) -> str:
    domain = HOTEL["EMAIL"].split("@")[-1]
    return f"{local_part}@{domain}"


def _brand_token() -> str:
    """Compact brand token for SMS sender IDs and M-Pesa references."""
    return HOTEL["SHORT_NAME"].replace(" ", "")

# ---------------------------------------------------------------------------
# Applications
# ---------------------------------------------------------------------------
DJANGO_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "django.contrib.humanize",
]

THIRD_PARTY_APPS = [
    "corsheaders",
    "django_filters",
    "django_q",
    "rest_framework",
    "drf_spectacular",
]

LOCAL_APPS = [
    "apps.common",
    "apps.accounts",
    "apps.rooms",
    "apps.rates",
    "apps.bookings",
    "apps.payments",
    "apps.facilities",
    "apps.frontdesk",
    "apps.content",
    "apps.notifications",
    "apps.integrations",
]

INSTALLED_APPS = DJANGO_APPS + THIRD_PARTY_APPS + LOCAL_APPS

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.locale.LocaleMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "apps.common.middleware.RequestIDMiddleware",
    "apps.accounts.middleware.CurrentUserMiddleware",
    "apps.common.middleware.CSPReportOnlyMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.template.context_processors.i18n",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

# ---------------------------------------------------------------------------
# Database - Postgres everywhere real, SQLite for a frictionless local run
# ---------------------------------------------------------------------------
if env.bool("USE_SQLITE", default=False):
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
            "ATOMIC_REQUESTS": True,
        }
    }
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": env("POSTGRES_DB", default="hotel"),
            "USER": env("POSTGRES_USER", default="hotel"),
            "PASSWORD": env("POSTGRES_PASSWORD", default="hotel"),
            "HOST": env("POSTGRES_HOST", default="localhost"),
            "PORT": env("POSTGRES_PORT", default="5432"),
            "CONN_MAX_AGE": 60,
            "ATOMIC_REQUESTS": True,
        }
    }

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# ---------------------------------------------------------------------------
# Auth
# ---------------------------------------------------------------------------
AUTH_USER_MODEL = "accounts.User"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
        "OPTIONS": {"min_length": 10},
    },
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LOGIN_URL = "/admin/login/"
LOGIN_REDIRECT_URL = "/"

SESSION_COOKIE_HTTPONLY = True
CSRF_COOKIE_HTTPONLY = False  # the React client reads it for the X-CSRFToken header
SESSION_COOKIE_AGE = 60 * 60 * 12  # a front desk shift

# ---------------------------------------------------------------------------
# i18n - English and Swahili, Kenya time
# ---------------------------------------------------------------------------
LANGUAGE_CODE = "en"
LANGUAGES = [("en", "English"), ("sw", "Kiswahili")]
LOCALE_PATHS = [BASE_DIR / "locale"]
ROOM_RELEASE_TIME = env("ROOM_RELEASE_TIME")
ROOM_RELEASE_DAY_OFFSET = env("ROOM_RELEASE_DAY_OFFSET")
ROOM_HOLD_BLOCKS_ONLINE_AVAILABILITY = env("ROOM_HOLD_BLOCKS_ONLINE_AVAILABILITY")
AUTO_RELEASE_WITHOUT_CHECKOUT = env("AUTO_RELEASE_WITHOUT_CHECKOUT")
HOTEL_TIMEZONE = env(
    "HOTEL_TIMEZONE", default=env("TIME_ZONE", default="Africa/Nairobi")
)
CHECKIN_TIME = env("CHECKIN_TIME")
CHECKOUT_TIME = env("CHECKOUT_TIME")
TIME_ZONE = HOTEL_TIMEZONE
USE_I18N = True
USE_TZ = True

# ---------------------------------------------------------------------------
# Static and media
# ---------------------------------------------------------------------------
STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STATICFILES_DIRS = [BASE_DIR / "static"] if (BASE_DIR / "static").exists() else []
MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"

STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
}

# ---------------------------------------------------------------------------
# DRF
# ---------------------------------------------------------------------------
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework.authentication.SessionAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticatedOrReadOnly",
    ],
    "DEFAULT_PAGINATION_CLASS": "apps.common.pagination.StandardPagination",
    "PAGE_SIZE": 20,
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.OrderingFilter",
    ],
    "DEFAULT_RENDERER_CLASSES": [
        "rest_framework.renderers.JSONRenderer",
        "rest_framework.renderers.BrowsableAPIRenderer",
    ],
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.ScopedRateThrottle",
    ],
    "DEFAULT_THROTTLE_RATES": {
        "browse": env("THROTTLE_BROWSE"),
        "booking": env("THROTTLE_BOOKING"),
        "hold": env("THROTTLE_HOLD"),
        "enquiry": env("THROTTLE_ENQUIRY"),
        "newsletter": env("THROTTLE_NEWSLETTER"),
        "lookup": env("THROTTLE_LOOKUP"),
        "payment": env("THROTTLE_PAYMENT"),
        "webhook": env("THROTTLE_WEBHOOK"),
        "login": env("THROTTLE_LOGIN"),
    },
    # Behind the production proxy, use the real client IP for throttling.
    # Trust X-Forwarded-For only from configured trusted proxies and read the
    # client IP from the right side (never leftmost). Keep NUM_PROXIES aligned.
    "NUM_PROXIES": env.int("NUM_PROXIES", default=0),
    "EXCEPTION_HANDLER": "apps.common.exceptions.api_exception_handler",
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    # Reports use ?format=csv|json for their own output format; without this,
    # DRF treats the same parameter as a renderer override and returns 404.
    "URL_FORMAT_OVERRIDE": None,
}

# Public API schema/docs are a development convenience. Production turns them
# off by default (see prod.py) so the live API surface is not advertised.
API_DOCS_ENABLED = env.bool("API_DOCS_ENABLED", default=True)

SPECTACULAR_SETTINGS = {
    "TITLE": f"{HOTEL['NAME']} API",
    "DESCRIPTION": "Bilingual hotel website, booking and front desk API.",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "SERVE_PERMISSIONS": ["rest_framework.permissions.AllowAny"],
    "COMPONENT_SPLIT_REQUEST": True,
    "SWAGGER_UI_SETTINGS": {"deepLinking": True, "persistAuthorization": True},
    # Stable component names keep `check --deploy` free of schema warnings and
    # stop the generated frontend types from changing on every regeneration.
    "ENUM_NAME_OVERRIDES": {
        "GuestLanguageEnum": "apps.facilities.models.GUEST_LANGUAGE_CHOICES",
        "ApiLanguageEnum": (("en", "en"), ("sw", "sw")),
        "BookingStatusEnum": "apps.bookings.models.BookingStatus",
        "FacilityStatusEnum": "apps.facilities.models.TableBooking.Status",
        "ContactStatusEnum": "apps.notifications.models.ContactMessage.Status",
        "GymDayPassStatusEnum": "apps.facilities.models.GymDayPass.Status",
        "GymEnquiryStatusEnum": "apps.facilities.models.GymMembershipEnquiry.Status",
        "RoomStatusEnum": "apps.rooms.models.Room.Status",
        "PaymentStatusEnum": "apps.payments.models.Payment.Status",
        "PaymentProviderEnum": "apps.payments.models.Payment.Provider",
    },
}

# ---------------------------------------------------------------------------
# CORS / CSRF
# ---------------------------------------------------------------------------
CORS_ALLOWED_ORIGINS = env("CORS_ALLOWED_ORIGINS")
CORS_ALLOWED_ORIGIN_REGEXES = env("CORS_ALLOWED_ORIGIN_REGEXES")
CORS_ALLOW_CREDENTIALS = True
CORS_EXPOSE_HEADERS = ["X-Request-ID"]
CSRF_TRUSTED_ORIGINS = env("CSRF_TRUSTED_ORIGINS")

# A frontend on another site (Vercel -> Render) needs SameSite=None on both the
# session and CSRF cookies. Same-origin reverse proxies keep the safer Lax value.
_default_cookie_samesite = (
    "None" if (CORS_ALLOWED_ORIGINS or CORS_ALLOWED_ORIGIN_REGEXES) else "Lax"
)
SESSION_COOKIE_SAMESITE = env("SESSION_COOKIE_SAMESITE") or _default_cookie_samesite
CSRF_COOKIE_SAMESITE = env("CSRF_COOKIE_SAMESITE") or _default_cookie_samesite
SESSION_COOKIE_SECURE = env("SESSION_COOKIE_SECURE")
CSRF_COOKIE_SECURE = env("CSRF_COOKIE_SECURE")
if SESSION_COOKIE_SAMESITE == "None":
    # Browsers reject SameSite=None cookies unless they are also Secure.
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True

# ---------------------------------------------------------------------------
# Security headers (production values come from env / prod.py)
# ---------------------------------------------------------------------------
SECURE_SSL_REDIRECT = env("SECURE_SSL_REDIRECT")
SECURE_HSTS_SECONDS = env("SECURE_HSTS_SECONDS")
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "strict-origin-when-cross-origin"
SECURE_CROSS_ORIGIN_OPENER_POLICY = "same-origin"

# Step 2.6: collect CSP violations before switching to enforcement. Django admin
# needs inline styles/scripts, and the API is JSON-only, so this policy is
# intentionally permissive where the built-in admin still requires it.
CSP_REPORT_ONLY_POLICY = (
    "default-src 'self'; "
    "base-uri 'self'; "
    "object-src 'none'; "
    "frame-ancestors 'none'; "
    "form-action 'self'; "
    "img-src 'self' data: https:; "
    "font-src 'self' data:; "
    "style-src 'self' 'unsafe-inline'; "
    "script-src 'self' 'unsafe-inline'; "
    "connect-src 'self'"
)
X_FRAME_OPTIONS = "DENY"
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
# Trusted reverse proxies for right-side client-IP resolution in callback auth.
# Leave empty to fall back to NUM_PROXIES-only trust (less explicit, but keeps
# existing deployments working until TRUSTED_PROXY_IPS is configured).
TRUSTED_PROXY_IPS = tuple(
    ip.strip() for ip in env("TRUSTED_PROXY_IPS", default="").split(",") if ip.strip()
)

# ---------------------------------------------------------------------------
# Email
# ---------------------------------------------------------------------------
EMAIL_BACKEND = env(
    "EMAIL_BACKEND", default="django.core.mail.backends.console.EmailBackend"
)
EMAIL_HOST = env("EMAIL_HOST", default="localhost")
EMAIL_PORT = env.int("EMAIL_PORT", default=587)
EMAIL_HOST_USER = env("EMAIL_HOST_USER", default="")
EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD", default="")
EMAIL_USE_TLS = env.bool("EMAIL_USE_TLS", default=True)
EMAIL_TIMEOUT = env.int("EMAIL_TIMEOUT", default=10)
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", default=HOTEL["EMAIL"])
FRONT_DESK_EMAIL = env(
    "FRONT_DESK_EMAIL", default=_email_on_hotel_domain("frontdesk")
)
MANAGER_EMAIL = env("MANAGER_EMAIL", default=_email_on_hotel_domain("manager"))
MANAGER_PHONE = env("MANAGER_PHONE", default=HOTEL["PHONE"])

# ---------------------------------------------------------------------------
# Payments and integrations
# ---------------------------------------------------------------------------
PAYMENTS_SANDBOX = env.bool("PAYMENTS_SANDBOX", default=False)
# Independent switches so each method can be disabled without a code deploy.
PAYMENTS_MPESA_ENABLED = env.bool("PAYMENTS_MPESA_ENABLED", default=True)
PAYMENTS_CARD_ENABLED = env.bool("PAYMENTS_CARD_ENABLED", default=True)
PAYMENTS_BANK_ENABLED = env.bool("PAYMENTS_BANK_ENABLED", default=True)
BANK_REMINDER_HOURS_BEFORE_EXPIRY = env.int("BANK_REMINDER_HOURS_BEFORE_EXPIRY", default=6)
BANK_INSTRUCTIONS_EN = env("BANK_INSTRUCTIONS_EN", default="Use your booking reference as the payment narration and upload proof after payment.")
BANK_INSTRUCTIONS_SW = env("BANK_INSTRUCTIONS_SW", default="Tumia nambari ya uhifadhi kama maelezo ya malipo kisha upakie uthibitisho baada ya kulipa.")
JENGA_ENABLED = env.bool("JENGA_ENABLED", default=False)
JENGA_MERCHANT_CODE = env("JENGA_MERCHANT_CODE", default="")
JENGA_CONSUMER_SECRET = env("JENGA_CONSUMER_SECRET", default="")
JENGA_API_KEY = env("JENGA_API_KEY", default="")
JENGA_BASE_URL = env("JENGA_BASE_URL", default="")
# A pending STK Push older than this many minutes is queried from Daraja.
MPESA_QUERY_STALE_MINUTES = env.int("MPESA_QUERY_STALE_MINUTES", default=2)
# Never query one STK Push more than this many times; staff intervention wins.
MPESA_QUERY_MAX_ATTEMPTS = env.int("MPESA_QUERY_MAX_ATTEMPTS", default=3)
# C2B (paybill) callbacks are opt-in because they require URL registration.
MPESA_C2B_ENABLED = env.bool("MPESA_C2B_ENABLED", default=False)
MPESA_C2B_VALIDATION_URL = env("MPESA_C2B_VALIDATION_URL", default="")
MPESA_C2B_CONFIRMATION_URL = env("MPESA_C2B_CONFIRMATION_URL", default="")
# Separate flag for anything that can mark a payment paid without a gateway.
# Development and test enable it; production forces it off and refuses to start.
PAYMENT_SIMULATION_ALLOWED = env.bool(
    "PAYMENT_SIMULATION_ALLOWED", default=False
)

MPESA_ENV = env("MPESA_ENV", default="sandbox")
MPESA_BASE_URL = env(
    "MPESA_BASE_URL", default="https://sandbox.safaricom.co.ke"
)
MPESA_CONSUMER_KEY = env("MPESA_CONSUMER_KEY", default="")
MPESA_CONSUMER_SECRET = env("MPESA_CONSUMER_SECRET", default="")
MPESA_SHORTCODE = env("MPESA_SHORTCODE", default="")
MPESA_PASSKEY = env("MPESA_PASSKEY", default="")
MPESA_CALLBACK_URL = env(
    "MPESA_CALLBACK_URL",
    default="http://localhost:8000/api/v1/payments/webhooks/mpesa/",
)
# Optional shared secret for a trusted internal relay that can inject
# X-Callback-Secret after receiving a real Daraja callback. Daraja itself cannot
# send custom headers; production source control is MPESA_ALLOWED_IPS.
MPESA_CALLBACK_SECRET = env("MPESA_CALLBACK_SECRET", default="")
MPESA_TRANSACTION_TYPE = env(
    "MPESA_TRANSACTION_TYPE", default="CustomerPayBillOnline"
)
MPESA_ACCOUNT_REFERENCE = env("MPESA_ACCOUNT_REFERENCE", default=_brand_token())
MPESA_SIMULATE = env.bool("MPESA_SIMULATE", default=False)
# Safaricom Daraja callback source IPs (comma-separated). Source: Safaricom
# Daraja docs "IP whitelisting" (https://developer.safaricom.co.ke/apis/GettingStarted,
# mirrored at https://daraja.lumierelabs.xyz/docs/daraja#ip-whitelisting).
# Confirm the current list with Safaricom before go-live.
MPESA_ALLOWED_IPS = env.list("MPESA_ALLOWED_IPS", default=[])

CARD_GATEWAY = env("CARD_GATEWAY", default="stub")
CARD_BASE_URL = env("CARD_BASE_URL", default="")
CARD_CONSUMER_KEY = env("CARD_CONSUMER_KEY", default="")
CARD_CONSUMER_SECRET = env("CARD_CONSUMER_SECRET", default="")
CARD_CALLBACK_SECRET = env("CARD_CALLBACK_SECRET", default="")
# Pesapal v3 IPN docs do not document a signed IPN webhook; the IPN is treated
# as a trigger and settlement depends on server-side GetTransactionStatus.
# Keep HMAC verification off by default; enable only for a relay/provider that
# actually signs the exact body with CARD_CALLBACK_SECRET.
CARD_IPN_SIGNATURE_REQUIRED = env.bool("CARD_IPN_SIGNATURE_REQUIRED", default=False)
# Hosted checkout: all gateway configuration is env-only.
CARD_IPN_ID = env("CARD_IPN_ID", default="")
CARD_CALLBACK_URL = env(
    "CARD_CALLBACK_URL",
    default="http://localhost:8000/api/v1/payments/webhooks/card/ipn/",
)
CARD_RETURN_URL = env(
    "CARD_RETURN_URL", default="http://localhost:5173/payment/return"
)
CARD_CANCEL_URL = env(
    "CARD_CANCEL_URL", default="http://localhost:5173/payment/cancel"
)
# Money is only returned through the gateway when explicitly requested.
CARD_REFUNDS_VIA_API = env.bool("CARD_REFUNDS_VIA_API", default=False)
CARD_QUERY_STALE_MINUTES = env.int("CARD_QUERY_STALE_MINUTES", default=2)
CARD_QUERY_MAX_ATTEMPTS = env.int("CARD_QUERY_MAX_ATTEMPTS", default=3)

BANK_NAME = env("BANK_NAME", default="")
BANK_ACCOUNT_NAME = env("BANK_ACCOUNT_NAME", default="")
BANK_ACCOUNT_NUMBER = env("BANK_ACCOUNT_NUMBER", default="")
BANK_BRANCH = env("BANK_BRANCH", default="")
BANK_SWIFT = env("BANK_SWIFT", default="")
BANK_HOLD_HOURS = env.int("BANK_HOLD_HOURS", default=24)
# Bank proof uploads: local filesystem by default; set to S3-compatible backend in production.
BANK_PROOF_STORAGE_BACKEND = env("BANK_PROOF_STORAGE_BACKEND", default="")
BANK_PROOF_S3_BUCKET = env("BANK_PROOF_S3_BUCKET", default="")
BANK_PROOF_S3_REGION = env("BANK_PROOF_S3_REGION", default="")
BANK_PROOF_S3_ENDPOINT_URL = env("BANK_PROOF_S3_ENDPOINT_URL", default="")
BANK_PROOF_S3_ACCESS_KEY_ID = env("BANK_PROOF_S3_ACCESS_KEY_ID", default="")
BANK_PROOF_S3_SECRET_ACCESS_KEY = env("BANK_PROOF_S3_SECRET_ACCESS_KEY", default="")
BANK_PROOF_SIGNED_URL_SECONDS = env.int("BANK_PROOF_SIGNED_URL_SECONDS", default=300)

SMS_PROVIDER = env("SMS_PROVIDER", default="stub")
SMS_USERNAME = env("SMS_USERNAME", default="")
SMS_API_KEY = env("SMS_API_KEY", default="")
SMS_SENDER_ID = env("SMS_SENDER_ID", default=_brand_token()[:11])
SMS_SEND_ENABLED = env.bool("SMS_SEND_ENABLED", default=False)

HOTELPLUS_ADAPTER = env("HOTELPLUS_ADAPTER", default="manual_export")

# ---------------------------------------------------------------------------
# django-q2 - database broker, no Redis
# ---------------------------------------------------------------------------
Q_CLUSTER = {
    "name": env("Q_CLUSTER_NAME", default="hotel_jobs"),
    "workers": env.int("Q_CLUSTER_WORKERS", default=2),
    "timeout": env.int("Q_CLUSTER_TIMEOUT", default=120),
    "retry": env.int("Q_CLUSTER_RETRY", default=180),
    "sync": env.bool("Q_CLUSTER_SYNC", default=False),
    "orm": "default",
    "catch_up": False,
    "save_limit": 250,
    "label": "Hotel jobs",
}

# Data retention is opt-in. Even `apply_retention --apply` is a dry run until
# this is enabled, and no recurring schedule installs the command.
RETENTION_APPLY_ENABLED = env.bool("RETENTION_APPLY_ENABLED", default=False)

# Request ID is returned to clients and attached to log records.
REQUEST_ID_HEADER = "X-Request-ID"

# ---------------------------------------------------------------------------
# Logging and opt-in error reporting
# ---------------------------------------------------------------------------
LOG_FORMAT = env("LOG_FORMAT").lower()
LOG_HANDLER = "json_console" if LOG_FORMAT == "json" else "console"

# Empty by default: no remote reporting, no SDK dependency and no network calls.
SENTRY_DSN = env("SENTRY_DSN")
SENTRY_RELEASE = env("SENTRY_RELEASE")
SENTRY_ENVIRONMENT = env("SENTRY_ENVIRONMENT")
BACKUP_HEARTBEAT_FILE = env("BACKUP_HEARTBEAT_FILE")

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "filters": {
        "request_id": {"()": "apps.common.logging.RequestIDFilter"},
    },
    "formatters": {
        "verbose": {
            "format": "{levelname} {asctime} {name} [{request_id}] {message}",
            "style": "{",
        },
        "json": {"()": "apps.common.logging.SafeJSONFormatter"},
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "verbose",
            "filters": ["request_id"],
        },
        "json_console": {
            "class": "logging.StreamHandler",
            "formatter": "json",
            "filters": ["request_id"],
        },
    },
    "root": {"handlers": [LOG_HANDLER], "level": "INFO"},
    "loggers": {
        "apps": {"handlers": [LOG_HANDLER], "level": "INFO", "propagate": False},
        "django.request": {
            "handlers": [LOG_HANDLER],
            "level": "WARNING",
            "propagate": False,
        },
    },
}

from apps.common.monitoring import configure_monitoring  # noqa: E402

configure_monitoring(
    dsn=SENTRY_DSN,
    release=SENTRY_RELEASE,
    environment=SENTRY_ENVIRONMENT,
)
