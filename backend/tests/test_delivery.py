import pytest

from app.services import delivery as delivery_service
from app.services.delivery import RouteResult, apply_slabs
from tests.conftest import admin, auth, customer, make_product

SLABS = {"slabs": [{"up_to_km": 3, "charge": 30}, {"up_to_km": 5, "charge": 50}, {"up_to_km": 10, "charge": 80}],
         "beyond_last_slab": {"mode": "manual", "charge": None}}


class FakeProvider(delivery_service.BaseProvider):
    name = "fake"

    def __init__(self, distance_km: float):
        self.distance_km = distance_km
        self.geocoded: list[str] = []

    def ready(self) -> bool:
        return True

    def geocode(self, address: str):
        self.geocoded.append(address)
        return 17.40, 78.58, None

    def route(self, origin, dest):
        return RouteResult(distance_km=self.distance_km, duration_min=12.0)


@pytest.mark.parametrize(
    "km,charge,manual",
    [(0.4, 30, False), (3, 30, False), (3.01, 50, False), (5, 50, False), (9.99, 80, False), (10, 80, False),
     (10.1, None, True), (42, None, True)],
)
def test_apply_slabs(km, charge, manual):
    got_charge, got_manual = apply_slabs(km, SLABS)
    assert got_manual is manual
    assert (float(got_charge) if got_charge is not None else None) == charge


def test_apply_slabs_fixed_beyond():
    cfg = {**SLABS, "beyond_last_slab": {"mode": "fixed", "charge": 150}}
    charge, manual = apply_slabs(25, cfg)
    assert float(charge) == 150 and manual is False


def _address(client, headers) -> int:
    r = client.post(
        "/api/customers/addresses",
        json={"recipient_name": "A Person", "phone": "9876543210", "line1": "5 Test Street",
              "city": "Hyderabad", "state": "Telangana", "pincode": "500039"},
        headers=auth(headers),
    )
    return r.json()["id"]


def test_quote_unavailable_without_provider(client):
    headers = customer(client)
    r = client.post("/api/delivery/calculate", json={"address_id": _address(client, headers)}, headers=auth(headers))
    assert r.status_code == 200
    body = r.json()
    assert body["available"] is False and body["charge"] is None and "store pickup" in body["message"].lower()


def test_quote_uses_road_distance_and_admin_slabs(client, monkeypatch):
    headers = customer(client)
    address_id = _address(client, headers)
    adm = admin(client)
    # forget any cached shop coordinates so this test observes the origin being geocoded
    client.put("/api/admin/settings", json={"origin": {"lat": None, "lng": None}}, headers=auth(adm))
    provider = FakeProvider(4.2)
    monkeypatch.setattr(delivery_service, "get_provider", lambda: provider)
    body = client.post("/api/delivery/calculate", json={"address_id": address_id}, headers=auth(headers)).json()
    assert body == {**body, "available": True, "provider": "fake", "distance_km": 4.2, "charge": 50.0,
                    "requires_manual_approval": False, "origin_verified": False}
    assert any("Boduppal" in q for q in provider.geocoded)  # shop origin was geocoded (and cached, unverified)

    # admin changes the slabs -> the same distance is priced differently
    adm = admin(client)
    new = {"delivery": {"slabs": [{"up_to_km": 2, "charge": 20}, {"up_to_km": 6, "charge": 65}]}}
    assert client.put("/api/admin/settings", json=new, headers=auth(adm)).status_code == 200
    body = client.post("/api/delivery/calculate", json={"address_id": address_id}, headers=auth(headers)).json()
    assert body["charge"] == 65.0
    bad = {"delivery": {"slabs": [{"up_to_km": 5, "charge": 20}, {"up_to_km": 5, "charge": 30}]}}
    assert client.put("/api/admin/settings", json=bad, headers=auth(adm)).status_code == 422
    client.put("/api/admin/settings", json={"delivery": SLABS}, headers=auth(adm))  # restore defaults

    provider.distance_km = 14
    body = client.post("/api/delivery/calculate", json={"address_id": address_id}, headers=auth(headers)).json()
    assert body["available"] is False and body["requires_manual_approval"] is True and body["charge"] is None


def test_delivery_order_charges_server_side(client, monkeypatch):
    headers = customer(client)
    address_id = _address(client, headers)
    p = make_product(price=1000, stock=3)
    client.post("/api/cart/items", json={"variant_id": p["variant_id"], "quantity": 1}, headers=auth(headers))
    provider = FakeProvider(7.5)
    monkeypatch.setattr(delivery_service, "get_provider", lambda: provider)

    preview = client.post(
        "/api/orders/preview", json={"fulfilment": "delivery", "address_id": address_id}, headers=auth(headers)
    ).json()
    assert preview["delivery_charge"] == 80 and preview["total"] == 1080 and preview["can_place"] is True

    r = client.post(
        "/api/orders",
        json={"fulfilment": "delivery", "payment_method": "cod", "address_id": address_id, "delivery_charge": 0},
        headers=auth(headers),
    )
    assert r.status_code == 201, r.text
    order = r.json()
    assert order["delivery_charge"] == 80 and order["total"] == 1080 and order["delivery_distance_km"] == 7.5
    assert order["delivery"]["status"] == "pending" and order["address"]["pincode"] == "500039"

    adm = admin(client)
    url = f"/api/admin/orders/{order['id']}"
    assigned = client.put(f"{url}/delivery", json={"assigned_to": "Delivery Person", "assigned_phone": "9000000001"},
                          headers=auth(adm)).json()
    assert assigned["delivery"]["status"] == "assigned" and assigned["delivery"]["assigned_to"] == "Delivery Person"
    done = client.put(f"{url}/status", json={"status": "out_for_delivery"}, headers=auth(adm)).json()
    assert done["delivery"]["status"] == "out_for_delivery" and done["delivery"]["dispatched_at"]

    # beyond the last slab the order is refused instead of being under-charged
    provider.distance_km = 30
    client.post("/api/cart/items", json={"variant_id": p["variant_id"], "quantity": 1}, headers=auth(headers))
    r = client.post(
        "/api/orders", json={"fulfilment": "delivery", "payment_method": "cod", "address_id": address_id},
        headers=auth(headers),
    )
    assert r.status_code == 409 and "contact the shop" in r.json()["detail"]


class PickyProvider(FakeProvider):
    """Only finds an address once the house and street parts have been dropped."""

    def geocode(self, address: str):
        self.geocoded.append(address)
        if address.startswith(("12-3", "Lane 4")):
            raise delivery_service.DeliveryError("We could not locate this address. Please check it and try again")
        return 17.40, 78.58, None


def test_geocode_falls_back_to_the_area_but_never_wider():
    provider = PickyProvider(4.2)
    address = "12-3, Lane 4, Peerzadiguda, Hyderabad, Telangana, 500098, India"
    lat, lng, approximate = delivery_service._geocode_destination(provider, address)
    assert (lat, lng, approximate) == (17.40, 78.58, True)
    assert provider.geocoded[-1] == "Peerzadiguda, Hyderabad, Telangana, 500098, India"

    # an address found as written is not marked approximate
    exact = FakeProvider(4.2)
    assert delivery_service._geocode_destination(exact, address)[2] is False
    assert exact.geocoded == [address]

    # nothing broader than "area, city, state, PIN, India" is ever tried
    class NeverFinds(FakeProvider):
        def geocode(self, address: str):
            self.geocoded.append(address)
            raise delivery_service.DeliveryError("not found")

    lost = NeverFinds(4.2)
    with pytest.raises(delivery_service.DeliveryError):
        delivery_service._geocode_destination(lost, address)
    assert lost.geocoded[-1] == "Peerzadiguda, Hyderabad, Telangana, 500098, India"
    assert len(lost.geocoded) == 3
