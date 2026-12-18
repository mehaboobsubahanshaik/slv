import json

import pytest
from sqlalchemy import func, select

from app.core import db as db_module
from app.core.config import settings
from app.models.misc import Notification
from app.services import payments as gateway
from tests.conftest import admin, auth, customer, make_product, stock_of, unique


@pytest.fixture()
def online_order(client, monkeypatch):
    """A pending online order with a (mocked) gateway order attached."""
    headers = customer(client)
    p = make_product(price=1200, stock=3)
    client.post("/api/cart/items", json={"variant_id": p["variant_id"], "quantity": 1}, headers=auth(headers))
    order = client.post(
        "/api/orders", json={"fulfilment": "store_pickup", "payment_method": "online"}, headers=auth(headers)
    ).json()
    gateway_order_id = unique("order_")
    monkeypatch.setattr(gateway, "create_gateway_order", lambda amount, receipt, notes=None: {"id": gateway_order_id})
    created = client.post("/api/payments/create", json={"order_id": order["id"]}, headers=auth(headers))
    assert created.status_code == 200, created.text
    return {"headers": headers, "order": order, "gateway_order_id": gateway_order_id, "product": p,
            "create": created.json()}


def _fake_remote(order_id, amount_paise, status="captured"):
    return lambda payment_id: {"id": payment_id, "order_id": order_id, "amount": amount_paise, "status": status,
                               "method": "upi"}


def test_signature_helpers():
    sig = gateway.checkout_signature("order_1", "pay_1")
    assert gateway.verify_checkout_signature("order_1", "pay_1", sig) is True
    assert gateway.verify_checkout_signature("order_1", "pay_2", sig) is False
    assert gateway.verify_checkout_signature("order_1", "pay_1", "") is False
    body = b'{"event":"payment.captured"}'
    assert gateway.verify_webhook_signature(body, gateway.webhook_signature(body)) is True
    assert gateway.verify_webhook_signature(body + b" ", gateway.webhook_signature(body)) is False
    assert gateway.verify_webhook_signature(body, None) is False
    assert gateway.to_paise(1234.5) == 123450


def test_payment_create_returns_server_amount(online_order):
    created = online_order["create"]
    assert created["amount"] == 120000 and created["currency"] == "INR"
    assert created["gateway_order_id"] == online_order["gateway_order_id"]
    assert created["key_id"] == "rzp_test_dummy"
    assert online_order["order"]["status"] == "pending_payment"


def test_payment_create_503_when_gateway_not_configured(client, monkeypatch):
    headers = customer(client)
    monkeypatch.setattr(settings, "RAZORPAY_KEY_ID", "")
    r = client.post("/api/payments/create", json={"order_id": 1}, headers=auth(headers))
    assert r.status_code == 503 and "not configured" in r.json()["detail"]
    # ...and an online order cannot even be created, so nothing is ever faked
    p = make_product()
    client.post("/api/cart/items", json={"variant_id": p["variant_id"], "quantity": 1}, headers=auth(headers))
    r = client.post("/api/orders", json={"fulfilment": "store_pickup", "payment_method": "online"}, headers=auth(headers))
    assert r.status_code == 503
    assert stock_of(p["variant_id"]) == 5


def test_verify_rejects_invalid_signature(client, online_order, monkeypatch):
    oid = online_order["gateway_order_id"]
    monkeypatch.setattr(gateway, "fetch_payment", _fake_remote(oid, 120000))
    r = client.post(
        "/api/payments/verify",
        json={"razorpay_order_id": oid, "razorpay_payment_id": "pay_bad", "razorpay_signature": "f" * 64},
        headers=auth(online_order["headers"]),
    )
    assert r.status_code == 400
    order = client.get(f"/api/orders/{online_order['order']['id']}", headers=auth(online_order["headers"])).json()
    assert order["payment_status"] == "pending" and order["status"] == "pending_payment"


def test_verify_valid_signature_marks_paid_once(client, online_order, monkeypatch):
    oid, headers = online_order["gateway_order_id"], online_order["headers"]
    pay_id = unique("pay_")
    monkeypatch.setattr(gateway, "fetch_payment", _fake_remote(oid, 120000))
    body = {"razorpay_order_id": oid, "razorpay_payment_id": pay_id,
            "razorpay_signature": gateway.checkout_signature(oid, pay_id)}
    r = client.post("/api/payments/verify", json=body, headers=auth(headers))
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "paid"
    order = r.json()["order"]
    assert order["payment_status"] == "paid" and order["status"] == "placed"
    assert order["payments"][0]["gateway_payment_id"] == pay_id and order["payments"][0]["gateway_method"] == "upi"
    again = client.post("/api/payments/verify", json=body, headers=auth(headers))  # replay
    assert again.status_code == 200 and again.json()["order"]["payment_status"] == "paid"
    # another customer cannot verify someone else's payment
    other = customer(client, "9123456783")
    assert client.post("/api/payments/verify", json=body, headers=auth(other)).status_code == 404


def test_verify_rejects_amount_mismatch(client, online_order, monkeypatch):
    oid, pay_id = online_order["gateway_order_id"], unique("pay_")
    monkeypatch.setattr(gateway, "fetch_payment", _fake_remote(oid, 100))  # gateway says ₹1 was paid
    r = client.post(
        "/api/payments/verify",
        json={"razorpay_order_id": oid, "razorpay_payment_id": pay_id,
              "razorpay_signature": gateway.checkout_signature(oid, pay_id)},
        headers=auth(online_order["headers"]),
    )
    assert r.status_code == 400


def _webhook(client, event: dict, event_id: str, signature: str | None = None):
    raw = json.dumps(event).encode()
    return client.post(
        "/api/payments/webhook", content=raw,
        headers={"x-razorpay-signature": signature if signature is not None else gateway.webhook_signature(raw),
                 "x-razorpay-event-id": event_id, "content-type": "application/json"},
    )


def _captured(oid: str, pay_id: str, amount: int = 120000) -> dict:
    return {"event": "payment.captured",
            "payload": {"payment": {"entity": {"id": pay_id, "order_id": oid, "amount": amount, "method": "upi"}}}}


def test_webhook_invalid_signature_rejected(client, online_order):
    r = _webhook(client, _captured(online_order["gateway_order_id"], "pay_x"), "evt_bad", signature="0" * 64)
    assert r.status_code == 400
    order = client.get(f"/api/orders/{online_order['order']['id']}", headers=auth(online_order["headers"])).json()
    assert order["payment_status"] == "pending"


def test_webhook_marks_paid_and_replay_is_idempotent(client, online_order):
    oid, pay_id, event_id = online_order["gateway_order_id"], unique("pay_"), unique("evt_")
    first = _webhook(client, _captured(oid, pay_id), event_id)
    assert first.status_code == 200 and first.json()["result"] == "paid"

    def paid_notifications() -> int:
        session = db_module.SessionLocal()
        try:
            return session.scalar(
                select(func.count(Notification.id)).where(
                    Notification.type == "payment_success",
                    Notification.user_id == int(online_order["headers"]["_id"]),
                )
            )
        finally:
            session.close()

    before = paid_notifications()
    for _ in range(2):  # gateway retries the same event
        assert _webhook(client, _captured(oid, pay_id), event_id).status_code == 200
    assert paid_notifications() == before == 1
    order = client.get(f"/api/orders/{online_order['order']['id']}", headers=auth(online_order["headers"])).json()
    assert order["payment_status"] == "paid" and order["status"] == "placed" and len(order["payments"]) == 1
    assert stock_of(online_order["product"]["variant_id"]) == 2  # decremented exactly once


def test_webhook_amount_mismatch_ignored_and_failure_recorded(client, online_order):
    oid = online_order["gateway_order_id"]
    r = _webhook(client, _captured(oid, "pay_small", amount=100), unique("evt_"))
    assert r.json() == {"status": "ignored", "reason": "amount mismatch"}
    failed = {"event": "payment.failed",
              "payload": {"payment": {"entity": {"id": "pay_f", "order_id": oid, "error_description": "Declined"}}}}
    assert _webhook(client, failed, unique("evt_")).json()["result"] == "failed"
    order = client.get(f"/api/orders/{online_order['order']['id']}", headers=auth(online_order["headers"])).json()
    assert order["payment_status"] == "failed" and order["payments"][0]["failure_reason"] == "Declined"
    assert order["status"] == "pending_payment"  # customer may retry until the payment window closes


def test_payment_after_cancellation_is_recorded_and_flagged_for_refund(client, online_order):
    """Money that arrives for a cancelled order is never silently kept or ignored."""
    headers, oid = online_order["headers"], online_order["gateway_order_id"]
    order_id = online_order["order"]["id"]
    cancelled = client.post(f"/api/orders/{order_id}/cancel", json={}, headers=auth(headers)).json()
    assert cancelled["status"] == "cancelled" and cancelled["payment_status"] == "cancelled"
    assert stock_of(online_order["product"]["variant_id"]) == 3
    assert _webhook(client, _captured(oid, unique("pay_")), unique("evt_")).status_code == 200
    order = client.get(f"/api/orders/{order_id}", headers=auth(headers)).json()
    assert order["status"] == "cancelled" and order["payment_status"] == "paid"  # visible, awaiting refund
    assert stock_of(online_order["product"]["variant_id"]) == 3
    adm = admin(client)
    notes = client.get("/api/notifications", params={"limit": 100}, headers=auth(adm)).json()
    assert any(n["type"] == "refund_required" and n["data"].get("order_id") == order_id for n in notes["items"])


def test_verify_refuses_payment_that_is_not_complete(client, online_order, monkeypatch):
    oid, pay_id = online_order["gateway_order_id"], unique("pay_")
    monkeypatch.setattr(gateway, "fetch_payment", _fake_remote(oid, 120000, status="created"))
    r = client.post(
        "/api/payments/verify",
        json={"razorpay_order_id": oid, "razorpay_payment_id": pay_id,
              "razorpay_signature": gateway.checkout_signature(oid, pay_id)},
        headers=auth(online_order["headers"]),
    )
    assert r.status_code == 409
    order = client.get(f"/api/orders/{online_order['order']['id']}", headers=auth(online_order["headers"])).json()
    assert order["payment_status"] == "pending"
