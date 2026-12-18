"""Razorpay integration (Orders API + checkout signature + webhooks).

Nothing here ever reports a payment as successful without a valid gateway signature.
Card / UPI credentials never touch this server: only gateway identifiers are stored.
"""
import hashlib
import hmac
import logging
from decimal import Decimal

import httpx
from fastapi import HTTPException, status

from app.core.config import settings

log = logging.getLogger("slv.payments")
RAZORPAY_API = "https://api.razorpay.com/v1"
HTTP_TIMEOUT = 20.0


def is_configured() -> bool:
    return settings.razorpay_configured


def require_configured() -> None:
    if not is_configured():
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Online payments are not configured yet. Please choose pay at store / on delivery, or contact the shop.",
        )


def to_paise(amount: Decimal) -> int:
    return int((Decimal(str(amount)) * 100).to_integral_value())


def _auth() -> tuple[str, str]:
    return settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET


def _request(method: str, path: str, json: dict | None = None) -> dict:
    try:
        r = httpx.request(method, f"{RAZORPAY_API}{path}", json=json, auth=_auth(), timeout=HTTP_TIMEOUT)
    except httpx.HTTPError as exc:
        log.error("razorpay unreachable: %s", exc)
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Payment gateway is unreachable, please try again")
    try:
        data = r.json()
    except ValueError:
        data = {}
    if r.status_code >= 400:
        description = (data.get("error") or {}).get("description") or "Payment gateway rejected the request"
        log.error("razorpay %s %s -> %s %s", method, path, r.status_code, description)
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"Payment gateway error: {description}")
    return data


def create_gateway_order(amount: Decimal, receipt: str, notes: dict | None = None) -> dict:
    require_configured()
    return _request(
        "POST",
        "/orders",
        {"amount": to_paise(amount), "currency": "INR", "receipt": receipt, "notes": notes or {}},
    )


def fetch_payment(payment_id: str) -> dict:
    require_configured()
    return _request("GET", f"/payments/{payment_id}")


def create_refund(payment_id: str, amount: Decimal, notes: dict | None = None) -> dict:
    require_configured()
    return _request("POST", f"/payments/{payment_id}/refund", {"amount": to_paise(amount), "notes": notes or {}})


def checkout_signature(order_id: str, payment_id: str, secret: str | None = None) -> str:
    key = (secret if secret is not None else settings.RAZORPAY_KEY_SECRET).encode()
    return hmac.new(key, f"{order_id}|{payment_id}".encode(), hashlib.sha256).hexdigest()


def verify_checkout_signature(order_id: str, payment_id: str, signature: str) -> bool:
    if not settings.RAZORPAY_KEY_SECRET or not signature:
        return False
    return hmac.compare_digest(checkout_signature(order_id, payment_id), signature)


def webhook_signature(body: bytes, secret: str | None = None) -> str:
    key = (secret if secret is not None else settings.RAZORPAY_WEBHOOK_SECRET).encode()
    return hmac.new(key, body, hashlib.sha256).hexdigest()


def verify_webhook_signature(body: bytes, signature: str | None) -> bool:
    if not settings.RAZORPAY_WEBHOOK_SECRET or not signature:
        return False
    return hmac.compare_digest(webhook_signature(body), signature)
