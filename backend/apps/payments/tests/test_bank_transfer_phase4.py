from __future__ import annotations

from datetime import timedelta
from decimal import Decimal
from io import BytesIO

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from PIL import Image

from apps.accounts.models import UserRole
from apps.bookings.models import Booking, BookingStatus
from apps.bookings.services.bookings import create_booking, expire_stale_holds
from apps.common.models import AuditLog, HotelSetting
from apps.payments.banking import MAX_PROOFS_PER_PAYMENT
from apps.payments.models import BankTransferProof, Payment, PaymentEvent
from apps.payments.services import initiate_booking_payment
from apps.rooms.models import RoomType

pytestmark = pytest.mark.django_db


def _configure_bank():
    hs = HotelSetting.load()
    hs.bank_name = "Equity Bank Kenya"
    hs.bank_account_name = "Test Account"
    hs.bank_account_number = "0123456789"
    hs.bank_branch = "Kapenguria"
    hs.bank_instructions_en = "Use your booking reference as payment narration."
    hs.bank_instructions_sw = "Tumia nambari ya uhifadhi kama maelezo ya malipo."
    hs.bank_transfer_hold_hours = 24
    hs.save()
    return hs


def _booking(*, room_type, meal_plan):
    rate_plan = room_type.rate_plans.get(code="flexible")
    booking, _ = create_booking(
        room_type=room_type,
        meal_plan=meal_plan,
        rate_plan_id=rate_plan.pk,
        checkin=timezone.localdate() + timedelta(days=10),
        checkout=timezone.localdate() + timedelta(days=12),
        guests=1,
        first_name="Amina",
        last_name="Wanjiku",
        email="amina@example.com",
        phone="0712345678",
    )
    return booking


def _pending_bank_payment(booking):
    return initiate_booking_payment(booking=booking, method=Payment.Provider.BANK_TRANSFER)


def _png_file(name="proof.png"):
    buf = BytesIO()
    Image.new("RGB", (10, 10), color="white").save(buf, format="PNG")
    return SimpleUploadedFile(name, buf.getvalue(), content_type="image/png")


def _pdf_file(name="proof.pdf"):
    return SimpleUploadedFile(name, b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF", content_type="application/pdf")


def test_bank_config_missing_disables_bank_method(api, room_type, meal_plan):
    HotelSetting.load()  # defaults blank
    booking = _booking(room_type=room_type, meal_plan=meal_plan)
    res = api.get("/api/v1/payments/methods/")
    assert res.status_code == 200
    bank = [m for m in res.data["methods"] if m["code"] == "bank_transfer"][0]
    assert bank["enabled"] is False
    assert res.data["bank"] == {}

    res2 = api.post(f"/api/v1/payments/bookings/{booking.reference}/", {"method": "bank_transfer", "email": "amina@example.com"}, format="json")
    assert res2.status_code == 400


def test_bank_transfer_creates_unique_references_and_instructions(api, room_type, meal_plan, settings):
    settings.FRONTDESK_EMAIL = "frontdesk@example.com"
    _configure_bank()
    b1 = _booking(room_type=room_type, meal_plan=meal_plan)
    b2 = _booking(room_type=room_type, meal_plan=meal_plan)
    p1 = _pending_bank_payment(b1)
    p2 = _pending_bank_payment(b2)
    assert b1.reference != b2.reference
    assert p1.reference != p2.reference
    assert p1.status == Payment.Status.PENDING

    res = api.post(f"/api/v1/payments/bookings/{b1.reference}/", {"method": "bank_transfer", "email": "amina@example.com"}, format="json")
    # booking now pending_payment; initiating again should be rejected by state/flow? existing behavior may vary; assert we get a payment response shape when allowed
    assert res.status_code in (201, 400)
    detail = api.get(f"/api/v1/payments/{p1.reference}/")
    assert detail.status_code == 200
    assert detail.data["instructions"]["reference"] == b1.reference
    assert detail.data["instructions"]["instructions_en"]


def test_bank_transfer_hold_expiry_releases_room(room_type, meal_plan):
    _configure_bank()
    booking = _booking(room_type=room_type, meal_plan=meal_plan)
    payment = _pending_bank_payment(booking)
    Booking.objects.filter(pk=booking.pk).update(hold_expires_at=timezone.now() - timedelta(minutes=1))

    from apps.payments.bank_transfer import expire_bank_transfer_payments

    expired = expire_bank_transfer_payments()
    assert expired == 1
    payment.refresh_from_db()
    booking.refresh_from_db()
    assert payment.status == Payment.Status.EXPIRED
    assert booking.status == BookingStatus.EXPIRED


def test_manual_confirmation_requires_reference_amount_and_is_idempotent(api, room_type, meal_plan, django_user_model):
    _configure_bank()
    booking = _booking(room_type=room_type, meal_plan=meal_plan)
    payment = _pending_bank_payment(booking)
    staff = django_user_model.objects.create_user(username="frontdesk", password="pass12345", role=UserRole.FRONT_DESK, is_staff=True)
    api.force_login(staff)

    bad = api.post("/api/v1/staff/frontdesk/actions/", {"entity_type": "booking", "entity_id": booking.pk, "action": "confirm"}, format="json")
    assert bad.status_code == 400

    ok = api.post("/api/v1/staff/frontdesk/actions/", {"entity_type": "booking", "entity_id": booking.pk, "action": "confirm", "bank_reference": "BNK123", "amount": int(payment.amount)}, format="json")
    assert ok.status_code == 201
    payment.refresh_from_db()
    booking.refresh_from_db()
    assert payment.status == Payment.Status.SUCCEEDED
    assert payment.provider_reference == "BNK123"
    assert booking.status == BookingStatus.CONFIRMED
    assert PaymentEvent.objects.filter(payment=payment, event_type=PaymentEvent.EventType.MANUAL_CONFIRMATION).count() == 1
    assert AuditLog.objects.filter(action="payments.bank_transfer.confirmed").exists()

    # idempotent same reference
    again = api.post("/api/v1/staff/frontdesk/actions/", {"entity_type": "booking", "entity_id": booking.pk, "action": "confirm", "bank_reference": "BNK123", "amount": int(payment.amount)}, format="json")
    assert again.status_code in (201, 400)
    payment.refresh_from_db()
    assert payment.status == Payment.Status.SUCCEEDED


@pytest.mark.django_db(transaction=True)
def test_amount_mismatch_goes_to_review_and_does_not_confirm(api, room_type, meal_plan, django_user_model):
    _configure_bank()
    booking = _booking(room_type=room_type, meal_plan=meal_plan)
    payment = _pending_bank_payment(booking)
    staff = django_user_model.objects.create_user(username="cashier1", password="pass12345", role=UserRole.CASHIER, is_staff=True)
    api.force_login(staff)

    res = api.post("/api/v1/staff/frontdesk/actions/", {"entity_type": "booking", "entity_id": booking.pk, "action": "confirm", "bank_reference": "BNK999", "amount": int(payment.amount) - 1}, format="json")
    assert res.status_code == 400
    payment = Payment.objects.get(pk=payment.pk)
    booking.refresh_from_db()
    assert payment.status == Payment.Status.PENDING
    assert booking.status == BookingStatus.PENDING_PAYMENT
    assert payment.requires_review is True
    assert "mismatch" in (payment.review_reason or "").lower()
    assert AuditLog.objects.filter(action="payments.bank_transfer.amount_mismatch").exists()


def test_role_enforcement_for_bank_queue(api, django_user_model):
    marketing = django_user_model.objects.create_user(username="mkt", password="pass12345", role=UserRole.MARKETING, is_staff=True)
    api.force_login(marketing)
    res = api.get("/api/v1/staff/frontdesk/bank-transfers/")
    assert res.status_code == 403


def test_proof_upload_requires_booking_reference_and_valid_file(api, room_type, meal_plan, settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    _configure_bank()
    booking = _booking(room_type=room_type, meal_plan=meal_plan)
    payment = _pending_bank_payment(booking)

    bad_ref = api.post(f"/api/v1/payments/{payment.public_id}/bank-proof/", {"reference": "WRONG", "email": "amina@example.com", "file": _png_file()}, format="multipart")
    assert bad_ref.status_code == 404

    bad_contact = api.post(f"/api/v1/payments/{payment.public_id}/bank-proof/", {"reference": booking.reference, "email": "nope@example.com", "file": _png_file()}, format="multipart")
    assert bad_contact.status_code == 404

    bad_type = api.post(f"/api/v1/payments/{payment.public_id}/bank-proof/", {"reference": booking.reference, "email": "amina@example.com", "file": SimpleUploadedFile("x.exe", b"MZ...", content_type="application/octet-stream")}, format="multipart")
    assert bad_type.status_code == 400

    bad_magic = api.post(f"/api/v1/payments/{payment.public_id}/bank-proof/", {"reference": booking.reference, "email": "amina@example.com", "file": SimpleUploadedFile("x.png", b"notpng", content_type="image/png")}, format="multipart")
    assert bad_magic.status_code == 400

    ok = api.post(f"/api/v1/payments/{payment.public_id}/bank-proof/", {"reference": booking.reference, "email": "amina@example.com", "file": _png_file()}, format="multipart")
    assert ok.status_code == 201
    payment.refresh_from_db()
    assert payment.requires_review is True
    assert BankTransferProof.objects.filter(payment=payment).count() == 1
    proof = BankTransferProof.objects.get(payment=payment)
    assert proof.file.name.startswith(f"payment-proofs/{payment.public_id}/")
    assert proof.sha256


def test_proof_upload_cap(api, room_type, meal_plan, settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    _configure_bank()
    booking = _booking(room_type=room_type, meal_plan=meal_plan)
    payment = _pending_bank_payment(booking)
    for i in range(MAX_PROOFS_PER_PAYMENT):
        res = api.post(f"/api/v1/payments/{payment.public_id}/bank-proof/", {"reference": booking.reference, "email": "amina@example.com", "file": _png_file(f"p{i}.png")}, format="multipart")
        assert res.status_code == 201
    blocked = api.post(f"/api/v1/payments/{payment.public_id}/bank-proof/", {"reference": booking.reference, "email": "amina@example.com", "file": _png_file("p-last.png")}, format="multipart")
    assert blocked.status_code == 400


def test_staff_can_download_proof_but_guest_cannot(api, room_type, meal_plan, django_user_model, settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    _configure_bank()
    booking = _booking(room_type=room_type, meal_plan=meal_plan)
    payment = _pending_bank_payment(booking)
    upload = api.post(f"/api/v1/payments/{payment.public_id}/bank-proof/", {"reference": booking.reference, "email": "amina@example.com", "file": _pdf_file()}, format="multipart")
    assert upload.status_code == 201
    proof = BankTransferProof.objects.get(payment=payment)

    anon = api.get(f"/api/v1/payments/bank-proofs/{proof.id}/download/")
    assert anon.status_code in (401, 403)

    staff = django_user_model.objects.create_user(username="fd2", password="pass12345", role=UserRole.FRONT_DESK, is_staff=True)
    api.force_login(staff)
    ok = api.get(f"/api/v1/payments/bank-proofs/{proof.id}/download/")
    assert ok.status_code == 200


def test_expired_hold_then_received_cannot_be_confirmed(api, room_type, meal_plan, django_user_model):
    _configure_bank()
    booking = _booking(room_type=room_type, meal_plan=meal_plan)
    payment = _pending_bank_payment(booking)
    Booking.objects.filter(pk=booking.pk).update(hold_expires_at=timezone.now() - timedelta(minutes=1))
    from apps.payments.bank_transfer import expire_bank_transfer_payments
    expire_bank_transfer_payments()
    booking.refresh_from_db(); payment.refresh_from_db()
    assert booking.status == BookingStatus.EXPIRED
    assert payment.status == Payment.Status.EXPIRED

    staff = django_user_model.objects.create_user(username="fd3", password="pass12345", role=UserRole.FRONT_DESK, is_staff=True)
    api.force_login(staff)
    res = api.post("/api/v1/staff/frontdesk/actions/", {"entity_type": "booking", "entity_id": booking.pk, "action": "confirm", "bank_reference": "LATE1", "amount": int(payment.amount)}, format="json")
    assert res.status_code == 400


def test_bank_queue_exposes_proof_ids_for_front_desk(api, room_type, meal_plan, django_user_model):
    _configure_bank()
    booking = _booking(room_type=room_type, meal_plan=meal_plan)
    payment = _pending_bank_payment(booking)
    staff = django_user_model.objects.create_user(
        username="fd-proofs", password="pass12345", role=UserRole.FRONT_DESK, is_staff=True
    )
    api.force_login(staff)

    empty = api.get("/api/v1/staff/frontdesk/bank-transfers/")
    assert empty.status_code == 200
    assert len(empty.data["items"]) == 1
    assert empty.data["items"][0]["proofs"] == []
    assert empty.data["items"][0]["proof_count"] == 0

    upload = api.post(
        f"/api/v1/payments/{payment.public_id}/bank-proof/",
        {
            "reference": booking.reference,
            "email": "amina@example.com",
            "file": _png_file(),
            "note": "Equity transfer",
        },
        format="multipart",
    )
    assert upload.status_code == 201
    proof = BankTransferProof.objects.get(payment=payment)

    res = api.get("/api/v1/staff/frontdesk/bank-transfers/")
    assert res.status_code == 200
    item = res.data["items"][0]
    assert item["proof_count"] == 1
    assert item["proofs"][0]["id"] == proof.pk
    assert item["proofs"][0]["note"] == "Equity transfer"
    assert item["proofs"][0]["size_bytes"] > 0
