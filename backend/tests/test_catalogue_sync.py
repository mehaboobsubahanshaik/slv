from datetime import timedelta

from sqlalchemy import func, select

from app.core import db as db_module
from app.core.utils import now_utc
from app.models.catalogue import GlobalDevice
from app.models.product import Product
from app.services import catalogue_sync
from app.services.gsmarena import (
    ApiShGsmArenaProvider,
    DeviceDetails,
    DeviceSummary,
    details_from_payload,
    parse_memory_variants,
    parse_release_date,
)
from tests.conftest import admin, auth, unique


class FakeProvider:
    def __init__(self, name: str, devices: dict[str, DeviceDetails], configured: bool = True):
        self.name = name
        self.devices = devices
        self.configured = configured
        self.detail_calls: list[str] = []

    def is_configured(self) -> bool:
        return self.configured

    def fetch_latest(self):
        return [DeviceSummary(source_id=sid, name=d.name) for sid, d in self.devices.items()]

    def fetch_details(self, source_id: str) -> DeviceDetails:
        self.detail_calls.append(source_id)
        return self.devices[source_id]

    def search(self, query, brand=None, limit=20):
        return []


def _details(source_id: str, brand: str, name: str, chipset: str = "Chip A") -> DeviceDetails:
    return DeviceDetails(
        source_id=source_id, name=name, brand=brand, url=f"https://example.test/{source_id}",
        image="https://example.test/img.jpg", announced="2026, November 01",
        release_status="Available. Released 2026, November 20",
        release_date=parse_release_date("Available. Released 2026, November 20"),
        highlights={"chipset": chipset, "battery": "5000"},
        specs={"Platform": {"Chipset": chipset}, "Battery": {"Type": "5000 mAh"}}, chipset=chipset,
        battery_mah=5000, memory_variants=[(8.0, 128.0), (12.0, 256.0)],
    )


def _run(provider, **kwargs):
    session = db_module.SessionLocal()
    try:
        entry = catalogue_sync.run_sync(session, provider=provider, **kwargs)
        return {"status": entry.status, "seen": entry.devices_seen, "added": entry.devices_added,
                "updated": entry.devices_updated, "message": entry.message, "errors": entry.errors}
    finally:
        session.close()


def _count(source: str) -> int:
    session = db_module.SessionLocal()
    try:
        return session.scalar(select(func.count(GlobalDevice.id)).where(GlobalDevice.source == source))
    finally:
        session.close()


def test_parsers():
    assert parse_release_date("Available. Released 2023, September 22").isoformat() == "2023-09-22"
    assert parse_release_date("Coming soon. Exp. release 2027, Q1") is None
    assert parse_memory_variants("256GB 8GB RAM, 512GB 8GB RAM, 1TB 12GB RAM") == [(8.0, 256.0), (8.0, 512.0), (12.0, 1024.0)]
    payload = {  # shape documented in https://api.sh/openapi/gsmarena.json
        "id": 12548, "name": "Apple iPhone 15 Pro Max", "brand": "Apple", "url": "u", "image": "i",
        "announced": "2023, September 12", "status": "Available. Released 2023, September 22",
        "highlights": {"chipset": "Apple A17 Pro", "battery": "4441", "camera_mp": "48"},
        "price": "$ 510.23", "battery_mah": 4441, "display_inches": 6.7,
        "spec_keys": {"os": "iOS 17", "internalmemory": "256GB 8GB RAM"},
        "specs": {"Misc": {"Colors": "Black", "Price": "$ 510.23"}, "Our Tests": {"Performance": "x"}},
    }
    d = details_from_payload(payload)
    assert (d.source_id, d.brand, d.battery_mah, d.display_inches, d.os) == ("12548", "Apple", 4441, 6.7, "iOS 17")
    assert d.memory_variants == [(8.0, 256.0)]
    assert d.specs == {"Misc": {"Colors": "Black"}}  # foreign store prices / lab scores are not kept


def test_sync_not_configured_logs_and_fetches_nothing():
    provider = FakeProvider(unique("src"), {"1": _details("1", "Samsung", "Samsung Galaxy T1")}, configured=False)
    result = _run(provider)
    assert result["status"] == "not_configured" and result["added"] == 0
    assert provider.detail_calls == [] and _count(provider.name) == 0
    assert ApiShGsmArenaProvider(api_key="").is_configured() is False


def test_sync_dedupes_and_updates_changed_specs(client):
    source = unique("src")
    tag = unique("T").upper()
    devices = {
        "101": _details("101", "Samsung", f"Samsung Galaxy {tag} Ultra"),
        "102": _details("102", "Samsung", f"Samsung  galaxy-{tag} ULTRA"),   # same model, different spelling / id
        "103": _details("103", "Vivo", f"vivo {tag} Pro"),
    }
    provider = FakeProvider(source, devices)
    first = _run(provider)
    assert first["status"] == "success" and first["seen"] == 3
    assert first["added"] == 2 and _count(source) == 2  # 101 and 102 collapse into one catalogue entry

    second = _run(provider)
    assert second["added"] == 0 and _count(source) == 2

    # after the refresh window a changed specification sheet is picked up as an update
    session = db_module.SessionLocal()
    try:
        for device in session.scalars(select(GlobalDevice).where(GlobalDevice.source == source)).unique().all():
            device.last_synced_at = now_utc() - timedelta(days=30)
        session.commit()
    finally:
        session.close()
    devices["103"] = _details("103", "Vivo", f"vivo {tag} Pro", chipset="Chip B")
    third = _run(provider)
    assert third["added"] == 0 and third["updated"] == 1 and _count(source) == 2

    session = db_module.SessionLocal()
    try:
        rows = session.scalars(select(GlobalDevice).where(GlobalDevice.source == source)).unique().all()
        vivo = next(d for d in rows if d.brand_name == "Vivo")
        assert vivo.status == "discovered" and vivo.verified is False and vivo.india_available is None
        assert vivo.specification.chipset == "Chip B" and len(vivo.variants) == 2
        assert vivo.release_date.isoformat() == "2026-11-20" and vivo.brand_id is not None
        vivo_id = vivo.id
        # discovery never creates products
        assert session.scalar(select(func.count(Product.id)).where(Product.global_device_id.in_([d.id for d in rows]))) == 0
    finally:
        session.close()

    # discovered entries are invisible to the public until an admin approves them
    assert client.get("/api/devices/search", params={"q": tag}).json()["total"] == 0
    assert client.get(f"/api/devices/{vivo_id}").status_code == 404
    adm = admin(client)
    pending = client.get("/api/admin/catalogue/devices", params={"status": "discovered", "q": tag}, headers=auth(adm)).json()
    assert pending["total"] == 2
    # a product cannot be created from an unapproved device
    r = client.post(f"/api/admin/catalogue/devices/{vivo_id}/create-product", json={}, headers=auth(adm))
    assert r.status_code == 409
    approved = client.post(f"/api/admin/catalogue/devices/{vivo_id}/approve", json={"india_available": True}, headers=auth(adm))
    assert approved.status_code == 200 and approved.json()["status"] == "approved" and approved.json()["verified"] is True
    found = client.get("/api/devices/search", params={"q": tag}).json()
    assert found["total"] == 1 and found["items"][0]["image_url"] is None  # source image is not licensed
    # approving still does not put anything on sale
    assert client.get("/api/products", params={"q": tag}).json()["total"] == 0
    # going on sale needs the shop's own price and stock
    r = client.post(f"/api/admin/catalogue/devices/{vivo_id}/create-product", json={"status": "available"}, headers=auth(adm))
    assert r.status_code == 422
    r = client.post(
        f"/api/admin/catalogue/devices/{vivo_id}/create-product",
        json={"status": "available", "variants": [{"ram": "8GB", "storage": "128GB", "colour": "Black",
                                                    "mrp": 21999, "price": 19999, "stock": 4}]},
        headers=auth(adm),
    )
    assert r.status_code == 201, r.text
    product = r.json()
    assert product["status"] == "available" and product["price"] == 19999 and product["global_device_id"] == vivo_id
    assert client.get("/api/products", params={"q": tag}).json()["total"] == 1
    logs = client.get("/api/admin/catalogue/logs", headers=auth(adm)).json()
    assert logs["total"] >= 3


def test_manual_sync_endpoint_and_cron_guard(client):
    adm = admin(client)
    r = client.post("/api/admin/catalogue/sync", headers=auth(adm))
    assert r.status_code == 200 and r.json()["status"] == "not_configured"  # no API key in tests -> no pretending
    assert client.post("/api/cron/catalogue-sync").status_code == 401
    assert client.post("/api/cron/catalogue-sync", headers={"Authorization": "Bearer wrong"}).status_code == 401
    ok = client.post("/api/cron/catalogue-sync", headers={"Authorization": "Bearer cron-test-secret"})
    assert ok.status_code == 200 and ok.json()["trigger"] == "cron"
