from django.urls import path

from .staff_views import (
    PaymentManualMatchView,
    PaymentRefreshView,
    PaymentRefundPreviewView,
    PaymentRefundView,
    PaymentReviewQueueView,
)

urlpatterns = [
    path("review/", PaymentReviewQueueView.as_view(), name="staff-payment-review"),
    path(
        "<str:reference>/refresh/",
        PaymentRefreshView.as_view(),
        name="staff-payment-refresh",
    ),
    path(
        "<str:reference>/match/",
        PaymentManualMatchView.as_view(),
        name="staff-payment-match",
    ),
    path(
        "<str:reference>/refund/",
        PaymentRefundView.as_view(),
        name="staff-payment-refund",
    ),
    path(
        "<str:reference>/refund-preview/",
        PaymentRefundPreviewView.as_view(),
        name="staff-payment-refund-preview",
    ),
]
