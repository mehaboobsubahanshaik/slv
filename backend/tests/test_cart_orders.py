from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

from sqlalchemy import select

from app.core import db as db_module
from app.core.utils import now_utc
from app.models.commerce import Combo, ComboItem, Coupon
from app.models.order import Order
from app.models.product import Product
from app.services import orders as order_service
from tests.conftest import admin, auth, customer, login, make_product, stock_of, unique


def add(client, headers, variant_id, quantity=1):
    return client.post("/api/cart/items", json={"variant_id": variant_id, "quantity": quantity}, headers=auth(headers))


def place(client, headers, **extra):
    body = {"fulfilment": "store_pickup", "payment_method": "cod", **extra}
    return client.post("/api/orders", json=body, headers=auth(headers))


def test_product_listing_filters(client):
    p = make_product(price=777, mrp=999, department="gadgets", category_slug="tripods", name=f"Zeta Tripod {unique()}")
    listing = client.get("/api/products", params={"department": "gadgets", "category": "tripods", "sort": "price_asc"}).json()
    assert listing["total"] >= 1 and {"items", "total", "page", "page_size"} <= set(listing)
    item = next(i for i in listing["items"] if i["id"] == p["product_id"])
    assert item["price"] == 777 and item["mrp"] == 999 and item["discount_percent"] == 22 and item["in_stock"] is True
    assert client.get("/api/products", params={"q": "Zeta Tripod", "offers": True}).json()["total"] >= 1
    assert client.get("/api/products", params={"brand": "samsung", "category": "tripods"}).json()["total"] == 0
    detail = client.get(f"/api/products/{p['slug']}").json()
    assert detail["variants"][0]["stock"] == 5 and detail["rating"] == {"average": None, "count": 0}
    hidden = make_product(status="discovered")
    assert client.get(f"/api/products/{hidden['slug']}").status_code == 404  # unapproved entries are never public


def test_cart_totals(client):
    headers = customer(client)
    a = make_product(price=1000, mrp=1200, stock=5)
    b = make_product(price=500, stock=5)
    assert add(client, headers, a["variant_id"], 2).status_code == 201
    cart = add(client, headers, b["variant_id"], 1).json()
    assert cart["item_count"] == 3
    assert cart["subtotal"] == 2500 and cart["mrp_total"] == 2900 and cart["savings"] == 400
    assert cart["total_before_delivery"] == 2500 and cart["has_issues"] is False
    line = next(i for i in cart["items"] if i["variant_id"] == a["variant_id"])
    cart = client.put(f"/api/cart/items/{line['id']}", json={"quantity": 1}, headers=auth(headers)).json()
    assert cart["subtotal"] == 1500
    cart = client.delete(f"/api/cart/items/{line['id']}", headers=auth(headers)).json()
    assert cart["subtotal"] == 500 and len(cart["items"]) == 1


def test_cart_rejects_more_than_stock_and_unsellable(client):
    headers = customer(client)
    p = make_product(stock=2)
    assert add(client, headers, p["variant_id"], 3).status_code == 409
    assert add(client, headers, p["variant_id"], 2).status_code == 201
    assert add(client, headers, p["variant_id"], 1).status_code == 409  # 2 already in cart
    approved_only = make_product(status="approved")
    assert add(client, headers, approved_only["variant_id"], 1).status_code == 409  # catalogue entry, not on sale


def test_coupon_and_combo_discounts(client, db):
    headers = customer(client)
    a = make_product(price=2000, stock=5)
    b = make_product(price=1000, stock=5)
    code = unique("CPN").upper()
    db.add(Coupon(code=code, discount_type="percent", discount_value=10, min_order_amount=1000, max_discount=150))
    combo = Combo(name="Test combo", slug=unique("combo"), discount_type="percent", discount_value=10)
    combo.items.append(ComboItem(variant_id=a["variant_id"], quantity=1))
    combo.items.append(ComboItem(variant_id=b["variant_id"], quantity=1))
    db.add(combo)
    db.commit()

    cart = client.post(f"/api/cart/combos/{combo.id}", headers=auth(headers)).json()
    assert cart["subtotal"] == 3000 and cart["combo_discount"] == 300 and cart["total_before_delivery"] == 2700
    assert client.post("/api/cart/coupon", json={"code": "NOPE"}, headers=auth(headers)).status_code == 409
    cart = client.post("/api/cart/coupon", json={"code": code.lower()}, headers=auth(headers)).json()
    assert cart["coupon"]["valid"] is True
    assert cart["coupon_discount"] == 150  # 10% of 2700 = 270, capped at 150
    assert cart["total_before_delivery"] == 2550

    order = place(client, headers).json()
    assert order["subtotal"] == 3000 and order["combo_discount"] == 300 and order["coupon_discount"] == 150
    assert order["total"] == 2550 and order["coupon_code"] == code
    db.expire_all()
    assert db.scalars(select(Coupon).where(Coupon.code == code)).one().used_count == 1


def test_order_requires_phone(client):
    headers = login(client)
    p = make_product()
    add(client, headers, p["variant_id"])
    r = place(client, headers)
    assert r.status_code == 409 and "mobile number" in r.json()["detail"]


def test_order_decrements_stock_and_ignores_client_prices(client):
    headers = customer(client)
    p = make_product(price=1500, stock=3)
    add(client, headers, p["variant_id"], 2)
    r = place(client, headers, total=1, delivery_charge=-500, subtotal=1)  # tampering attempts are ignored
    assert r.status_code == 201, r.text
    order = r.json()
    assert order["order_number"].startswith("SLV-")
    assert order["total"] == 3000 and order["delivery_charge"] == 0
    assert order["status"] == "placed" and order["payment_status"] == "pending" and order["payment_method"] == "cod"
    assert order["items"][0]["quantity"] == 2 and order["items"][0]["unit_price"] == 1500
    assert stock_of(p["variant_id"]) == 1
    assert client.get("/api/cart", headers=auth(headers)).json()["items"] == []
    listed = client.get("/api/orders", headers=auth(headers)).json()
    assert listed["total"] == 1 and listed["items"][0]["order_number"] == order["order_number"]
    # tracking: owner, or order number + matching phone
    assert client.post("/api/orders/track", json={"reference": order["order_number"], "phone": "9876543210"}).status_code == 200
    assert client.post("/api/orders/track", json={"reference": order["order_number"], "phone": "9000000000"}).status_code == 404
    other = customer(client, "9123456780")
    assert client.get(f"/api/orders/{order['order_number']}", headers=auth(other)).status_code == 404


def test_oversell_rejected(client):
    p = make_product(stock=1)
    first, second = customer(client), customer(client, "9123456780")
    assert add(client, first, p["variant_id"]).status_code == 201
    assert add(client, second, p["variant_id"]).status_code == 201  # both carts hold the last unit
    assert place(client, first).status_code == 201
    r = place(client, second)
    assert r.status_code == 409 and "out of stock" in r.json()["detail"]
    assert stock_of(p["variant_id"]) == 0
    # the sold-out product flips to out_of_stock and is no longer purchasable
    detail = client.get(f"/api/products/{p['slug']}").json()
    assert detail["status"] == "out_of_stock" and detail["in_stock"] is False


def test_concurrent_orders_for_last_unit(client):
    p = make_product(stock=1)
    buyers = [customer(client), customer(client, "9123456781")]
    for b in buyers:
        assert add(client, b, p["variant_id"]).status_code == 201
    with ThreadPoolExecutor(max_workers=2) as pool:
        codes = sorted(pool.map(lambda b: place(client, b).status_code, buyers))
    assert codes == [201, 409]
    assert stock_of(p["variant_id"]) == 0


def test_cancel_restores_stock(client):
    headers = customer(client)
    p = make_product(stock=1)
    add(client, headers, p["variant_id"])
    order = place(client, headers).json()
    assert stock_of(p["variant_id"]) == 0
    r = client.post(f"/api/orders/{order['id']}/cancel", json={"reason": "changed my mind"}, headers=auth(headers))
    assert r.status_code == 200 and r.json()["status"] == "cancelled"
    assert r.json()["payment_status"] == "cancelled" and r.json()["can_cancel"] is False  # nothing was collected
    assert stock_of(p["variant_id"]) == 1
    assert client.get(f"/api/products/{p['slug']}").json()["status"] == "available"
    # cancelling twice must not add stock twice
    client.post(f"/api/orders/{order['id']}/cancel", json={}, headers=auth(headers))
    assert stock_of(p["variant_id"]) == 1


def test_idempotent_order_creation(client):
    headers = customer(client)
    p = make_product(stock=4)
    add(client, headers, p["variant_id"])
    key = unique("idem-key-")
    first = place(client, headers, idempotency_key=key)
    add(client, headers, p["variant_id"])  # cart refilled, same key replayed
    second = place(client, headers, idempotency_key=key)
    assert first.status_code == 201 and second.status_code == 200
    assert first.json()["order_number"] == second.json()["order_number"]
    assert stock_of(p["variant_id"]) == 3


def test_admin_order_flow_and_cod_confirmation(client):
    headers, adm = customer(client), admin(client)
    p = make_product(price=800, stock=2)
    add(client, headers, p["variant_id"])
    order = place(client, headers).json()
    url = f"/api/admin/orders/{order['id']}"
    assert client.put(f"{url}/status", json={"status": "dispatched"}, headers=auth(adm)).status_code == 409  # pickup order
    assert client.put(f"{url}/status", json={"status": "nonsense"}, headers=auth(adm)).status_code == 422
    for step in ("confirmed", "packed", "ready_for_pickup", "delivered"):
        r = client.put(f"{url}/status", json={"status": step}, headers=auth(adm))
        assert r.status_code == 200 and r.json()["status"] == step
    paid = client.post(f"{url}/confirm-payment", headers=auth(adm)).json()
    assert paid["payment_status"] == "paid" and paid["payments"][0]["status"] == "paid"
    dash = client.get("/api/admin/dashboard", headers=auth(adm)).json()
    assert dash["sales_total"] >= 800 and dash["orders_completed"] >= 1 and len(dash["revenue_series"]) == 14
    # delivered customers may review; others may not
    review = client.post(f"/api/products/{p['slug']}/reviews", json={"rating": 5, "title": "Good"}, headers=auth(headers))
    assert review.status_code == 201
    stranger = customer(client, "9123456782")
    assert client.post(f"/api/products/{p['slug']}/reviews", json={"rating": 1}, headers=auth(stranger)).status_code == 403
    assert client.get(f"/api/products/{p['slug']}").json()["rating"] == {"average": 5.0, "count": 1}
    # customer notifications were written along the way
    notes = client.get("/api/notifications", headers=auth(headers)).json()
    assert notes["unread"] >= 3 and any(n["type"] == "order_placed" for n in notes["items"])
    # refund (cash) is recorded and the audit trail has entries
    refunded = client.post(f"{url}/refund", json={"reason": "returned", "restore_stock": True}, headers=auth(adm)).json()
    assert refunded["payment_status"] == "refunded" and refunded["refunds"][0]["amount"] == 800
    assert stock_of(p["variant_id"]) == 2
    logs = client.get("/api/admin/audit-logs", params={"action": "order."}, headers=auth(adm)).json()
    assert logs["total"] >= 5


def test_expire_unpaid_online_orders(client, db, monkeypatch):
    headers = customer(client)
    p = make_product(stock=2)
    add(client, headers, p["variant_id"], 2)
    order = place(client, headers, payment_method="online").json()
    assert order["status"] == "pending_payment" and stock_of(p["variant_id"]) == 0
    row = db.get(Order, order["id"])
    row.created_at = now_utc() - timedelta(hours=2)
    db.commit()
    session = db_module.SessionLocal()
    try:
        assert order_service.expire_pending_orders(session) >= 1
    finally:
        session.close()
    assert stock_of(p["variant_id"]) == 2
    expired = client.get(f"/api/orders/{order['id']}", headers=auth(headers)).json()
    assert expired["status"] == "cancelled" and expired["payment_status"] == "cancelled"


def test_wishlist_and_compare(client, db):
    headers = customer(client)
    a, b = make_product(), make_product()
    wl = client.post("/api/wishlist/items", json={"product_id": a["product_id"]}, headers=auth(headers)).json()
    assert wl["product_ids"] == [a["product_id"]]
    wl = client.delete(f"/api/wishlist/items/{a['product_id']}", headers=auth(headers)).json()
    assert wl["product_ids"] == []
    cmp = client.get("/api/products/compare", params={"ids": f"{a['product_id']},{b['slug']}"}).json()
    assert len(cmp["products"]) == 2 and cmp["spec_keys"] == ["Key"]
    assert client.get("/api/products/compare", params={"ids": str(a["product_id"])}).status_code == 422
    assert db.get(Product, a["product_id"]) is not None
