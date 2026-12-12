"""Bank transfer configuration, validation and proof-file helpers."""

from __future__ import annotations

import io
import os
import secrets
from dataclasses import dataclass

from django.conf import settings
from django.core.exceptions import ValidationError
from django.utils.text import get_valid_filename

from apps.common.models import HotelSetting

ALLOWED_PROOF_CONTENT_TYPES = {
    "application/pdf": ".pdf",
    "image/jpeg": ".jpg",
    "image/png": ".png",
}
ALLOWED_PROOF_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png"}
MAX_PROOF_BYTES = 5 * 1024 * 1024
MAX_PROOFS_PER_PAYMENT = 3


@dataclass(frozen=True)
class BankConfig:
    bank_name: str
    account_name: str
    account_number: str
    branch: str
    swift: str
    instructions_en: str
    instructions_sw: str

    @property
    def configured(self) -> bool:
        return all(
            [
                self.bank_name,
                self.account_name,
                self.account_number,
                self.branch,
                self.instructions_en,
                self.instructions_sw,
            ]
        )

    def as_dict(self) -> dict[str, str]:
        return {
            "bank_name": self.bank_name,
            "account_name": self.account_name,
            "account_number": self.account_number,
            "branch": self.branch,
            "swift": self.swift,
            "instructions_en": self.instructions_en,
            "instructions_sw": self.instructions_sw,
        }


def _clean(value: str | None) -> str:
    return str(value or "").strip()


def get_bank_config() -> BankConfig:
    """Read bank details from HotelSetting, falling back to env for bootstrap."""

    hotel = HotelSetting.load()
    return BankConfig(
        bank_name=_clean(hotel.bank_name) or _clean(settings.BANK_NAME),
        account_name=_clean(hotel.bank_account_name) or _clean(settings.BANK_ACCOUNT_NAME),
        account_number=_clean(hotel.bank_account_number) or _clean(settings.BANK_ACCOUNT_NUMBER),
        branch=_clean(hotel.bank_branch) or _clean(settings.BANK_BRANCH),
        swift=_clean(hotel.bank_swift) or _clean(settings.BANK_SWIFT),
        instructions_en=_clean(hotel.bank_instructions_en)
        or _clean(getattr(settings, "BANK_INSTRUCTIONS_EN", "")),
        instructions_sw=_clean(hotel.bank_instructions_sw)
        or _clean(getattr(settings, "BANK_INSTRUCTIONS_SW", "")),
    )


def bank_transfer_available() -> bool:
    if not bool(getattr(settings, "PAYMENTS_BANK_ENABLED", False)):
        return False
    return get_bank_config().configured


def bank_transfer_disabled_reason() -> str:
    if not bool(getattr(settings, "PAYMENTS_BANK_ENABLED", False)):
        return "Bank transfer is not enabled."
    missing = []
    config = get_bank_config()
    for field in (
        "bank_name",
        "account_name",
        "account_number",
        "branch",
        "instructions_en",
        "instructions_sw",
    ):
        if not getattr(config, field):
            missing.append(field)
    if missing:
        return "Bank transfer details are incomplete. Please contact the hotel."
    return ""


def validate_proof_upload(upload) -> tuple[str, bytes]:
    """Return (safe_extension, sanitized_bytes) or raise ValidationError."""

    name = get_valid_filename(getattr(upload, "name", "") or "proof")
    ext = os.path.splitext(name)[1].lower()
    if ext == ".jpeg":
        ext = ".jpg"
    content_type = str(getattr(upload, "content_type", "") or "").lower()
    if ext not in ALLOWED_PROOF_EXTENSIONS or content_type not in ALLOWED_PROOF_CONTENT_TYPES:
        raise ValidationError("Upload a PDF, JPG, or PNG file.")
    if ALLOWED_PROOF_CONTENT_TYPES[content_type] != ext:
        raise ValidationError("The file type does not match its contents.")

    size = int(getattr(upload, "size", 0) or 0)
    if size <= 0:
        raise ValidationError("The uploaded file is empty.")
    if size > MAX_PROOF_BYTES:
        raise ValidationError("The file is too large. The maximum size is 5 MB.")

    data = upload.read()
    if not data:
        raise ValidationError("The uploaded file is empty.")
    if len(data) > MAX_PROOF_BYTES:
        raise ValidationError("The file is too large. The maximum size is 5 MB.")

    if content_type == "application/pdf":
        if not data.startswith(b"%PDF-"):
            raise ValidationError("The PDF file is not valid.")
        # PDFs may contain metadata; we do not attempt lossy rewriting here.
        # They are stored privately with random names and never rendered inline.
        return ext, data

    try:
        from PIL import Image, ImageOps
    except Exception as exc:  # pragma: no cover - Pillow is installed
        raise ValidationError("Image uploads are not available right now.") from exc

    try:
        image = Image.open(io.BytesIO(data))
        image.verify()
    except Exception as exc:
        raise ValidationError("The image file is not valid.") from exc

    try:
        image = Image.open(io.BytesIO(data))
        image = ImageOps.exif_transpose(image)
        # Strip metadata by rebuilding pixels without EXIF/info payload.
        clean = Image.new(image.mode, image.size)
        clean.putdata(list(image.get_flattened_data()))
        output = io.BytesIO()
        fmt = "JPEG" if content_type == "image/jpeg" else "PNG"
        save_kwargs = {"format": fmt}
        if fmt == "JPEG":
            if clean.mode not in ("RGB", "L"):
                clean = clean.convert("RGB")
            save_kwargs.update({"quality": 90, "optimize": True})
        clean.save(output, **save_kwargs)
        sanitized = output.getvalue()
    except Exception as exc:
        raise ValidationError("The image could not be processed safely.") from exc

    if not sanitized or len(sanitized) > MAX_PROOF_BYTES:
        raise ValidationError("The image could not be processed safely.")
    return ext, sanitized


def proof_upload_path(instance, filename: str) -> str:
    ext = os.path.splitext(get_valid_filename(filename))[1].lower() or ".bin"
    token = secrets.token_hex(16)
    payment_id = getattr(getattr(instance, "payment", None), "public_id", "payment")
    return f"payment-proofs/{payment_id}/{token}{ext}"
