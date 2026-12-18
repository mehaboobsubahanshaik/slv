from datetime import date, timedelta

from tests.conftest import admin, auth, customer, login


def _book(client, headers, **extra):
    body = {"brand_name": "Samsung", "model": "Galaxy Test", "service_category_slug": "screen-replacement",
            "issue_description": "Screen cracked after a fall", **extra}
    return client.post("/api/repairs", json=body, headers=auth(headers))


def test_repair_requires_phone_and_valid_input(client):
    headers = login(client)
    assert _book(client, headers).status_code == 409  # mobile number is mandatory
    headers = customer(client)
    assert _book(client, headers, service_category_slug="no-such-service").status_code == 422
    past = (date.today() - timedelta(days=1)).isoformat()
    assert _book(client, headers, preferred_date=past).status_code == 422
    assert _book(client, headers, photos=["https://evil.example/x.png"]).status_code == 422
    assert _book(client, headers, service_mode="pickup_drop").status_code == 409  # pickup/drop is off by default


def test_repair_lifecycle(client):
    headers, adm = customer(client), admin(client)
    brand = next(b for b in client.get("/api/brands").json() if b["slug"] == "samsung")
    r = _book(client, headers, brand_id=brand["id"], preferred_date=(date.today() + timedelta(days=1)).isoformat())
    assert r.status_code == 201, r.text
    repair = r.json()
    ticket = repair["ticket_number"]
    assert ticket.startswith("SLR-") and repair["status"] == "booking_received"
    assert repair["service_category"]["slug"] == "screen-replacement" and repair["brand_name"] == "Samsung"
    assert [u["status"] for u in repair["updates"]] == ["booking_received"]

    url = f"/api/admin/repairs/{repair['id']}"
    assert client.put(url, json={"status": "bogus"}, headers=auth(adm)).status_code == 422
    assert client.put(url, json={"status": "device_received"}, headers=auth(headers)).status_code == 403
    for status in ("device_received", "diagnosis_in_progress"):
        assert client.put(url, json={"status": status}, headers=auth(adm)).json()["status"] == status
    internal = client.put(url, json={"note": "Needs a new panel", "note_visible_to_customer": False}, headers=auth(adm))
    assert internal.status_code == 200

    est = client.put(
        url, json={"estimate_amount": 2500, "estimate_note": "Display + labour", "diagnosis": "Panel damaged",
                   "technician_name": "Bench 1"},
        headers=auth(adm),
    ).json()
    assert est["status"] == "estimate_shared" and est["estimate_amount"] == 2500 and est["estimate_approved"] is None
    assert est["awaiting_customer_approval"] is True
    # work cannot start until the customer approves the estimate
    assert client.put(url, json={"status": "repair_in_progress"}, headers=auth(adm)).status_code == 409

    mine = client.get(f"/api/repairs/{ticket}", headers=auth(headers)).json()
    assert all(u["note"] != "Needs a new panel" for u in mine["updates"])  # internal note stays internal
    approved = client.post(f"/api/repairs/{ticket}/estimate-response", json={"approve": True}, headers=auth(headers)).json()
    assert approved["status"] == "repair_in_progress" and approved["estimate_approved"] is True
    assert client.post(f"/api/repairs/{ticket}/estimate-response", json={"approve": True}, headers=auth(headers)).status_code == 409

    for status in ("repair_completed", "ready_for_pickup"):
        assert client.put(url, json={"status": status}, headers=auth(adm)).json()["status"] == status
    final = client.put(url, json={"status": "delivered", "final_charge": 2400}, headers=auth(adm)).json()
    assert final["status"] == "delivered" and final["final_charge"] == 2400 and final["is_open"] is False
    assert [u["status"] for u in final["updates"]][-1] == "delivered"

    # visibility: other customers get 404; public tracking needs the matching phone
    other = customer(client, "9123456784")
    assert client.get(f"/api/repairs/{ticket}", headers=auth(other)).status_code == 404
    assert client.post("/api/repairs/track", json={"reference": ticket, "phone": "9000000000"}).status_code == 404
    tracked = client.post("/api/repairs/track", json={"reference": ticket, "phone": "9876543210"}).json()
    assert tracked["status"] == "delivered" and tracked["service"] == "Screen Replacement"
    assert client.get("/api/repairs", headers=auth(headers)).json()["total"] == 1
    listed = client.get("/api/admin/repairs", params={"q": ticket}, headers=auth(adm)).json()
    assert listed["total"] == 1
    notes = client.get("/api/notifications", headers=auth(headers)).json()
    assert {"repair_booked", "repair_estimate", "repair_status"} <= {n["type"] for n in notes["items"]}


def test_customer_can_decline_estimate_and_cancel(client):
    headers, adm = customer(client), admin(client)
    repair = _book(client, headers).json()
    url = f"/api/admin/repairs/{repair['id']}"
    client.put(url, json={"estimate_amount": 900}, headers=auth(adm))
    declined = client.post(
        f"/api/repairs/{repair['id']}/estimate-response", json={"approve": False, "note": "Too costly"}, headers=auth(headers)
    ).json()
    assert declined["estimate_approved"] is False and declined["status"] == "ready_for_pickup"

    second = _book(client, headers).json()
    cancelled = client.post(f"/api/repairs/{second['id']}/cancel", headers=auth(headers)).json()
    assert cancelled["status"] == "cancelled" and cancelled["can_cancel"] is False
