"""Image uploads: Cloudinary when CLOUDINARY_URL is set, otherwise local ./uploads (development)."""
import logging
import uuid
from pathlib import Path

from fastapi import HTTPException, UploadFile, status

from app.core.config import BACKEND_DIR, settings

log = logging.getLogger("slv.storage")

UPLOAD_DIR = BACKEND_DIR / "uploads"
MAX_BYTES = 5 * 1024 * 1024
ALLOWED_CONTENT_TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}
SAFE_FOLDERS = {"products", "repairs", "banners", "brands", "misc"}


def sniff_image_type(data: bytes) -> str | None:
    """Identify the real file type from magic bytes (never trust the declared content-type alone)."""
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return None


def cloudinary_enabled() -> bool:
    return bool(settings.CLOUDINARY_URL)


def read_validated(upload: UploadFile) -> tuple[bytes, str]:
    declared = (upload.content_type or "").lower()
    if declared not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "Only JPEG, PNG or WebP images are allowed")
    data = upload.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "Image is larger than 5 MB")
    if not data:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Empty file")
    actual = sniff_image_type(data)
    if actual is None:
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "File content is not a valid JPEG, PNG or WebP image")
    return data, actual


def save_image(upload: UploadFile, folder: str = "misc") -> str:
    if folder not in SAFE_FOLDERS:
        folder = "misc"
    data, ext = read_validated(upload)
    name = uuid.uuid4().hex

    if cloudinary_enabled():
        import cloudinary
        import cloudinary.uploader

        cloudinary.config(cloudinary_url=settings.CLOUDINARY_URL, secure=True)
        try:
            result = cloudinary.uploader.upload(
                data, folder=f"slv/{folder}", public_id=name, resource_type="image", overwrite=False
            )
        except Exception as exc:
            log.exception("cloudinary upload failed")
            raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Image storage failed — please try again") from exc
        return result["secure_url"]

    target_dir = UPLOAD_DIR / folder
    target_dir.mkdir(parents=True, exist_ok=True)
    path: Path = target_dir / f"{name}.{ext}"
    path.write_bytes(data)
    return f"{settings.PUBLIC_BASE_URL.rstrip('/')}/uploads/{folder}/{name}.{ext}"


def is_own_upload(url: str) -> bool:
    """True when the URL points at storage this backend manages (used to validate client-supplied photo URLs)."""
    if not url:
        return False
    if url.startswith(f"{settings.PUBLIC_BASE_URL.rstrip('/')}/uploads/"):
        return True
    return cloudinary_enabled() and url.startswith("https://res.cloudinary.com/")
