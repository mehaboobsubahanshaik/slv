"""Small shared helpers."""
import re
import secrets
import unicodedata
from datetime import datetime, timezone
from decimal import ROUND_HALF_UP, Decimal

_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
TWO_PLACES = Decimal("0.01")


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def slugify(text: str) -> str:
    text = unicodedata.normalize("NFKD", text or "").encode("ascii", "ignore").decode("ascii")
    text = re.sub(r"[^a-zA-Z0-9]+", "-", text).strip("-").lower()
    return text or "item"


def model_key(text: str) -> str:
    """Normalised key used to de-duplicate device models ("Galaxy S-24  Ultra" -> "galaxys24ultra")."""
    text = unicodedata.normalize("NFKD", text or "").encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-z0-9+]+", "", text.lower())


def money(value) -> Decimal:
    if value is None:
        return Decimal("0.00")
    return Decimal(str(value)).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


def normalise_phone(raw: str) -> str:
    """Return a 10-digit Indian mobile number or raise ValueError."""
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    if not re.fullmatch(r"[6-9]\d{9}", digits):
        raise ValueError("Enter a valid 10-digit Indian mobile number")
    return digits


def valid_pincode(raw: str) -> str:
    digits = re.sub(r"\D", "", raw or "")
    if not re.fullmatch(r"[1-9]\d{5}", digits):
        raise ValueError("Enter a valid 6-digit PIN code")
    return digits


def random_code(length: int = 5) -> str:
    return "".join(secrets.choice(_CODE_ALPHABET) for _ in range(length))


def public_number(prefix: str) -> str:
    """e.g. SLV-261216-K7QMX (order) / SLR-261216-9HT2B (repair ticket)."""
    return f"{prefix}-{now_utc():%y%m%d}-{random_code(5)}"
