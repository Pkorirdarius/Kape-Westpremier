from django.urls import path

from .views import (
    BankProofDownloadView,
    BankProofUploadView,
    BookingPaymentInitiateView,
    CardIpnSecretView,
    CardIpnView,
    CardPaymentStatusView,
    CardWebhookView,
    GymPaymentInitiateView,
    MpesaC2BConfirmationView,
    MpesaC2BValidationView,
    MpesaWebhookView,
    PaymentDetailView,
    PaymentMethodsView,
    SandboxCompleteView,
)

urlpatterns = [
    path("methods/", PaymentMethodsView.as_view(), name="payment-methods"),
    path(
        "bookings/<str:reference>/",
        BookingPaymentInitiateView.as_view(),
        name="booking-payment-initiate",
    ),
    path(
        "gym/day-passes/<str:reference>/",
        GymPaymentInitiateView.as_view(),
        name="gym-payment-initiate",
    ),
    path("<str:reference>/", PaymentDetailView.as_view(), name="payment-detail"),
    path("<uuid:public_id>/bank-proof/", BankProofUploadView.as_view(), name="bank-proof-upload"),
    path("bank-proofs/<int:proof_id>/download/", BankProofDownloadView.as_view(), name="bank-proof-download"),
    path(
        "<str:reference>/sandbox-complete/",
        SandboxCompleteView.as_view(),
        name="payment-sandbox-complete",
    ),
    path("webhooks/mpesa/", MpesaWebhookView.as_view(), name="mpesa-webhook"),
    path(
        "webhooks/mpesa/c2b/validation/",
        MpesaC2BValidationView.as_view(),
        name="mpesa-c2b-validation",
    ),
    path(
        "webhooks/mpesa/c2b/confirmation/",
        MpesaC2BConfirmationView.as_view(),
        name="mpesa-c2b-confirmation",
    ),
    path("webhooks/card/", CardWebhookView.as_view(), name="card-webhook"),
    path("webhooks/card/ipn/", CardIpnView.as_view(), name="card-ipn"),
    path(
        "webhooks/card/ipn/<str:secret>/",
        CardIpnSecretView.as_view(),
        name="card-ipn-secret",
    ),
    path(
        "card/<uuid:public_id>/status/",
        CardPaymentStatusView.as_view(),
        name="card-payment-status",
    ),
    path(
        "card/<uuid:public_id>/return/",
        CardPaymentStatusView.as_view(),
        name="card-payment-return",
    ),
    path(
        "card/<uuid:public_id>/cancel/",
        CardPaymentStatusView.as_view(),
        name="card-payment-cancel",
    ),
]
