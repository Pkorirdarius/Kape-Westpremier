"""Production settings. All secrets and hosts must be supplied by the environment."""

from django.core.exceptions import ImproperlyConfigured

from apps.common.production import enforce_production_hotel_settings
from apps.payments.production import enforce_production_payment_settings

from .base import *  # noqa: F401,F403

DEBUG = False

# The schema and Swagger UI are not part of the guest or staff product. Hide
# them by default; a deployment may opt in explicitly, but then only staff can
# read them.
API_DOCS_ENABLED = env.bool("API_DOCS_ENABLED", default=False)  # noqa: F405
SPECTACULAR_SETTINGS["SERVE_PERMISSIONS"] = [  # noqa: F405
    "rest_framework.permissions.IsAdminUser"
]

# Never allow seeded demo accounts in production, even if the environment says
# otherwise. Real staff accounts are created by a named administrator.
ALLOW_DEMO_USERS = False

SECRET_KEY = env("SECRET_KEY")  # noqa: F405
if SECRET_KEY == "insecure-dev-key-not-for-production":
    raise ImproperlyConfigured("Set a real SECRET_KEY in production.")

ALLOWED_HOSTS = env.list("ALLOWED_HOSTS")  # noqa: F405
if not ALLOWED_HOSTS:
    raise ImproperlyConfigured("Set ALLOWED_HOSTS in production.")

# Placeholder contact details must never reach a live guest-facing deploy.
enforce_production_hotel_settings(
    values=HOTEL,  # noqa: F405
    placeholders=HOTEL_PLACEHOLDERS,  # noqa: F405
)

# Refuse to start if anything could complete a payment without a gateway, or if
# callbacks cannot be authenticated. See docs/DEPLOYMENT.md.
enforce_production_payment_settings(
    payments_sandbox=PAYMENTS_SANDBOX,  # noqa: F405
    payment_simulation_allowed=PAYMENT_SIMULATION_ALLOWED,  # noqa: F405
    mpesa_simulate=MPESA_SIMULATE,  # noqa: F405
    card_gateway=CARD_GATEWAY,  # noqa: F405
    card_callback_secret=CARD_CALLBACK_SECRET,  # noqa: F405
    payments_card_enabled=PAYMENTS_CARD_ENABLED,  # noqa: F405
    mpesa_callback_secret=MPESA_CALLBACK_SECRET,  # noqa: F405
    mpesa_allowed_ips=MPESA_ALLOWED_IPS,  # noqa: F405
    card_base_url=CARD_BASE_URL,  # noqa: F405
    card_consumer_key=CARD_CONSUMER_KEY,  # noqa: F405
    card_consumer_secret=CARD_CONSUMER_SECRET,  # noqa: F405
    card_ipn_id=CARD_IPN_ID,  # noqa: F405
    card_refunds_via_api=CARD_REFUNDS_VIA_API,  # noqa: F405
    card_ipn_signature_required=CARD_IPN_SIGNATURE_REQUIRED,  # noqa: F405
)
PAYMENTS_SANDBOX = False
PAYMENT_SIMULATION_ALLOWED = False
MPESA_SIMULATE = False

SECURE_SSL_REDIRECT = env.bool("SECURE_SSL_REDIRECT", default=True)  # noqa: F405
SECURE_HSTS_SECONDS = env.int("SECURE_HSTS_SECONDS", default=31536000)  # noqa: F405
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

if EMAIL_BACKEND == "django.core.mail.backends.console.EmailBackend":  # noqa: F405
    raise ImproperlyConfigured("Configure a real EMAIL_BACKEND in production.")

if "rest_framework.renderers.BrowsableAPIRenderer" in REST_FRAMEWORK[  # noqa: F405
    "DEFAULT_RENDERER_CLASSES"
]:
    REST_FRAMEWORK["DEFAULT_RENDERER_CLASSES"] = [  # noqa: F405
        renderer
        for renderer in REST_FRAMEWORK["DEFAULT_RENDERER_CLASSES"]  # noqa: F405
        if renderer != "rest_framework.renderers.BrowsableAPIRenderer"
    ]
