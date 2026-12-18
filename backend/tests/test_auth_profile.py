from app.api.routes import auth as auth_routes
from app.core.config import settings
from tests.conftest import admin, auth, customer, login, unique


def test_health_and_public_store(client):
    assert client.get("/api/health").json()["status"] == "ok"
    store = client.get("/api/store").json()
    assert store["business_name"] == "Sri Lakshmi Venkateshwara Mobile Services Centre"
    assert store["phones"] == ["7893246940", "7075945454"]
    assert [s["up_to_km"] for s in store["delivery"]["slabs"]] == [3, 5, 10]
    assert store["payment_methods"] == {"online": True, "cod": True}  # dummy gateway keys in tests


def test_reference_slugs_match_frontend_contract(client):
    brands = {b["slug"] for b in client.get("/api/brands").json()}
    assert {"apple", "samsung", "google-pixel", "iqoo", "oneplus", "other"} <= brands and len(brands) == 15
    cats = {c["slug"]: c["department"] for c in client.get("/api/categories").json()}
    assert cats["smartphones"] == "mobiles"
    assert cats["front-back-skins"] == "accessories" and cats["otg-devices"] == "accessories"
    assert cats["bluetooth-earbuds"] == "gadgets" and cats["portable-gadgets"] == "gadgets"
    services = {s["slug"] for s in client.get("/api/service-categories").json()}
    assert {"screen-replacement", "speaker-microphone-repair", "software-troubleshooting", "general-servicing"} <= services


def test_dev_login_and_me(client):
    headers = login(client)
    me = client.get("/api/auth/me", headers=auth(headers)).json()
    assert me["user"]["email"] == headers["_email"]
    assert me["user"]["role"] == "customer"
    assert me["profile_complete"] is False


def test_auth_guard(client):
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/cart").status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer not-a-jwt"}).status_code == 401


def test_role_guard(client):
    cust = login(client)
    assert client.get("/api/admin/dashboard", headers=auth(cust)).status_code == 403
    assert client.get("/api/admin/settings", headers=auth(cust)).status_code == 403
    adm = admin(client)
    assert client.get("/api/auth/me", headers=auth(adm)).json()["user"]["role"] == "admin"
    assert client.get("/api/admin/dashboard", headers=auth(adm)).status_code == 200


def test_staff_cannot_use_admin_only_routes(client):
    adm = admin(client)
    staff = login(client)
    r = client.put(f"/api/admin/users/{staff['_id']}/role", json={"role": "staff", "is_technician": True}, headers=auth(adm))
    assert r.status_code == 200 and r.json()["role"] == "staff"
    staff = login(client, staff["_email"])  # fresh token (role is read from the DB anyway)
    assert client.get("/api/admin/orders", headers=auth(staff)).status_code == 200
    assert client.get("/api/admin/settings", headers=auth(staff)).status_code == 403
    assert client.post("/api/admin/products", json={}, headers=auth(staff)).status_code == 403


def test_dev_login_disabled_in_production(client, monkeypatch):
    monkeypatch.setattr(settings, "ENVIRONMENT", "production")
    r = client.post("/api/auth/dev-login", json={"email": "x@example.com"})
    assert r.status_code == 404


def test_google_verify_not_configured_and_mocked(client, monkeypatch):
    r = client.post("/api/auth/verify", json={"id_token": "x" * 40})
    assert r.status_code == 503  # GOOGLE_CLIENT_ID missing -> never pretend
    email = f"{unique('g')}@example.com"
    monkeypatch.setattr(
        auth_routes, "verify_google_id_token",
        lambda token: {"email": email, "name": "Google User", "sub": unique("sub"), "picture": None},
    )
    r = client.post("/api/auth/verify", json={"id_token": "x" * 40})
    assert r.status_code == 200
    body = r.json()
    assert body["user"]["email"] == email and body["token_type"] == "bearer" and body["access_token"]


def test_phone_validation_and_normalisation(client):
    headers = login(client)
    for bad in ("12345", "1234567890", "98765abc10", ""):
        assert client.put("/api/customers/profile", json={"phone": bad}, headers=auth(headers)).status_code == 422
    r = client.put("/api/customers/profile", json={"phone": "+91 98765-43210"}, headers=auth(headers))
    assert r.status_code == 200
    assert r.json()["user"]["phone"] == "9876543210"
    assert r.json()["profile_complete"] is True


def test_addresses_crud_and_default(client):
    headers = customer(client)
    base = {"recipient_name": "A Person", "phone": "9876543210", "line1": "1 Main Road",
            "city": "Hyderabad", "state": "Telangana", "pincode": "500039"}
    assert client.post("/api/customers/addresses", json={**base, "pincode": "12"}, headers=auth(headers)).status_code == 422
    first = client.post("/api/customers/addresses", json=base, headers=auth(headers)).json()
    assert first["is_default"] is True
    second = client.post("/api/customers/addresses", json={**base, "label": "Work"}, headers=auth(headers)).json()
    assert second["is_default"] is False
    r = client.post(f"/api/customers/addresses/{second['id']}/default", headers=auth(headers))
    assert r.json()["is_default"] is True
    listed = client.get("/api/customers/addresses", headers=auth(headers)).json()
    assert [a["id"] for a in listed if a["is_default"]] == [second["id"]]
    # another customer cannot touch it
    other = customer(client, "9123456780")
    assert client.delete(f"/api/customers/addresses/{second['id']}", headers=auth(other)).status_code == 404
    assert client.delete(f"/api/customers/addresses/{second['id']}", headers=auth(headers)).status_code == 200
    listed = client.get("/api/customers/addresses", headers=auth(headers)).json()
    assert len(listed) == 1 and listed[0]["is_default"] is True
