import base64
from pathlib import Path

from app.services import storage
from tests.conftest import admin, auth, customer, make_product, stock_of, unique

PNG_1X1 = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
)


def _refs(client):
    brand = next(b for b in client.get("/api/brands").json() if b["slug"] == "other")
    category = next(c for c in client.get("/api/categories").json() if c["slug"] == "power-banks")
    return brand["id"], category["id"]


def test_admin_product_lifecycle(client):
    adm, cust = admin(client), customer(client)
    brand_id, category_id = _refs(client)
    name = f"Admin Made Power Bank {unique()}"
    base = {"name": name, "department": "accessories", "brand_id": brand_id, "category_id": category_id,
            "description": "Entered by the shop", "specs": {"Capacity": "10000 mAh"}}

    assert client.post("/api/admin/products", json=base, headers=auth(cust)).status_code == 403
    # cannot go on sale without a priced variant; selling price can never exceed MRP
    assert client.post("/api/admin/products", json={**base, "status": "available"}, headers=auth(adm)).status_code == 409
    bad = {**base, "variants": [{"mrp": 100, "price": 150, "stock": 1}]}
    assert client.post("/api/admin/products", json=bad, headers=auth(adm)).status_code == 422

    r = client.post(
        "/api/admin/products",
        json={**base, "status": "available",
              "variants": [{"colour": "Black", "mrp": 1500, "price": 1200, "stock": 3, "is_default": True}]},
        headers=auth(adm),
    )
    assert r.status_code == 201, r.text
    product = r.json()
    variant = product["variants"][0]
    assert product["status"] == "available" and product["price"] == 1200 and product["total_stock"] == 3
    assert product["is_demo"] is False and variant["sku"]
    public = client.get(f"/api/products/{product['slug']}").json()
    assert public["name"] == name and public["discount_percent"] == 20 and public["in_stock"] is True

    # stock follows inventory: zero -> out_of_stock, restock -> available again
    inv = f"/api/admin/variants/{variant['id']}/inventory"
    assert client.put(inv, json={"quantity": 0}, headers=auth(adm)).json()["status"] == "out_of_stock"
    assert client.get(f"/api/products/{product['slug']}").json()["in_stock"] is False
    restocked = client.put(inv, json={"adjust_by": 5}, headers=auth(adm)).json()
    assert restocked["status"] == "available" and stock_of(variant["id"]) == 5
    assert client.put(inv, json={"adjust_by": -50}, headers=auth(adm)).status_code == 409  # never negative

    # price change is recorded and visible
    updated = client.put(f"/api/admin/variants/{variant['id']}", json={"price": 1000}, headers=auth(adm)).json()
    assert updated["price"] == 1000
    edited = client.put(f"/api/admin/products/{product['id']}", json={"is_featured": True}, headers=auth(adm)).json()
    assert edited["is_featured"] is True
    assert client.get("/api/products", params={"featured": True, "q": name}).json()["total"] == 1

    # archive: hidden from the storefront, kept for history
    assert client.delete(f"/api/admin/products/{product['id']}", headers=auth(adm)).status_code == 200
    assert client.get(f"/api/products/{product['slug']}").status_code == 404
    kept = client.get(f"/api/admin/products/{product['id']}", headers=auth(adm)).json()
    assert kept["status"] == "discontinued" and kept["archived_at"]

    actions = {
        row["action"]
        for row in client.get("/api/admin/audit-logs", params={"entity_type": "product", "entity_id": product["id"]},
                              headers=auth(adm)).json()["items"]
    }
    assert {"product.create", "product.update", "product.archive"} <= actions


def test_image_upload_validation(client):
    adm, cust = admin(client), customer(client)
    p = make_product()
    url = f"/api/admin/products/{p['product_id']}/images"
    assert client.post(url, files={"files": ("a.png", PNG_1X1, "image/png")}, headers=auth(cust)).status_code == 403
    # a text file renamed to .png is rejected by content sniffing; so is a non-image content type
    fake = client.post(url, files={"files": ("a.png", b"<script>alert(1)</script>", "image/png")}, headers=auth(adm))
    assert fake.status_code == 415
    assert client.post(url, files={"files": ("a.svg", b"<svg/>", "image/svg+xml")}, headers=auth(adm)).status_code == 415

    r = client.post(url, files={"files": ("photo.png", PNG_1X1, "image/png")}, headers=auth(adm))
    assert r.status_code == 201, r.text
    image = r.json()[0]
    assert image["is_primary"] is True and "/uploads/products/" in image["url"] and image["url"].endswith(".png")
    saved = Path(storage.UPLOAD_DIR) / "products" / image["url"].rsplit("/", 1)[1]
    try:
        assert saved.read_bytes() == PNG_1X1
        assert client.get(f"/api/products/{p['slug']}").json()["image_url"] == image["url"]
        assert client.get(f"/uploads/products/{saved.name}").status_code == 200
        assert client.delete(f"/api/admin/images/{image['id']}", headers=auth(adm)).status_code == 200
        assert client.get(f"/api/products/{p['slug']}").json()["image_url"] is None
    finally:
        saved.unlink(missing_ok=True)


def test_demo_purge_keeps_real_products_and_order_history(client):
    adm, cust = admin(client), customer(client)
    demo = make_product(is_demo=True, name=f"Demo Thing {unique()}", stock=3)
    real = make_product(name=f"Real Thing {unique()}")
    assert client.get("/api/store").json()["has_demo_data"] is True
    client.post("/api/cart/items", json={"variant_id": demo["variant_id"], "quantity": 1}, headers=auth(cust))
    order = client.post("/api/orders", json={"fulfilment": "store_pickup", "payment_method": "cod"}, headers=auth(cust)).json()
    client.post("/api/cart/items", json={"variant_id": demo["variant_id"], "quantity": 1}, headers=auth(cust))

    assert client.delete("/api/admin/demo-data", headers=auth(cust)).status_code == 403
    r = client.delete("/api/admin/demo-data", headers=auth(adm))
    assert r.status_code == 200 and r.json()["products"] >= 1
    assert client.get(f"/api/products/{demo['slug']}").status_code == 404
    assert client.get(f"/api/products/{real['slug']}").status_code == 200
    assert client.get("/api/store").json()["has_demo_data"] is False
    assert client.get("/api/cart", headers=auth(cust)).json()["items"] == []  # demo lines left the cart
    # the past order still shows what was bought (snapshot), without a live product link
    kept = client.get(f"/api/orders/{order['id']}", headers=auth(cust)).json()
    assert kept["items"][0]["product_name"].startswith("Demo Thing") and kept["items"][0]["product_id"] is None


def test_settings_validation_and_public_store(client):
    adm = admin(client)
    settings = client.get("/api/admin/settings", headers=auth(adm)).json()
    assert settings["store_info"]["phones"] == ["7893246940", "7075945454"]
    assert settings["integrations"]["razorpay"] is True  # dummy keys in tests; values themselves are never returned
    assert "dummy_key_secret" not in client.get("/api/admin/settings", headers=auth(adm)).text

    # COD can be switched off by the admin and the storefront follows
    assert client.put("/api/admin/settings", json={"payments": {"cod_enabled": False}}, headers=auth(adm)).status_code == 200
    assert client.get("/api/store").json()["payment_methods"]["cod"] is False
    cust = customer(client)
    p = make_product()
    client.post("/api/cart/items", json={"variant_id": p["variant_id"], "quantity": 1}, headers=auth(cust))
    refused = client.post("/api/orders", json={"fulfilment": "store_pickup", "payment_method": "cod"}, headers=auth(cust))
    assert refused.status_code == 409 and stock_of(p["variant_id"]) == 5
    client.put("/api/admin/settings", json={"payments": {"cod_enabled": True}}, headers=auth(adm))
    assert client.get("/api/store").json()["payment_methods"]["cod"] is True

    # shop origin confirmed by the admin becomes verified
    r = client.put("/api/admin/settings", json={"origin": {"lat": 17.4, "lng": 78.58, "origin_verified": True}},
                   headers=auth(adm))
    assert r.status_code == 200 and r.json()["origin"]["origin_verified"] is True
    assert client.put("/api/admin/settings", json={"origin": {"lat": 999, "lng": 78.58}}, headers=auth(adm)).status_code == 422


def test_enquiries_and_recharge_are_recorded_not_simulated(client):
    adm = admin(client)
    r = client.post("/api/recharge/enquiry", json={"name": "A Person", "phone": "9876543210",
                                                   "mobile_number": "9876543211", "operator": "Test Operator",
                                                   "amount": 199})
    assert r.status_code == 201 and "no payment has been taken" in r.json()["message"]
    assert client.post("/api/enquiries", json={"name": "A Person", "phone": "98", "message": "Hello there"}).status_code == 422
    ok = client.post("/api/enquiries", json={"name": "A Person", "phone": "9876543210", "message": "Do you repair tablets?"})
    assert ok.status_code == 201
    listed = client.get("/api/admin/enquiries", params={"type": "recharge"}, headers=auth(adm)).json()
    assert listed["total"] >= 1 and listed["items"][0]["data"]["operator"] == "Test Operator"
