"""Reference data only — safe to run any number of times:  python -m app.seed

Seeds brands, categories, repair service types and default store settings. Everything here comes
from the shop's own signage / the project brief. No products, prices, stock, reviews or ratings.
"""
from sqlalchemy import select

from app.core.db import SessionLocal
from app.models.catalogue import Brand, Category, ServiceCategory
from app.models.enums import Department
from app.models.misc import StoreSetting
from app.services import settings_store

# (name, slug) — slugs are a contract with the 3D showroom frontend; do not change them casually.
BRANDS = [
    ("Apple", "apple"), ("Samsung", "samsung"), ("Vivo", "vivo"), ("Oppo", "oppo"), ("OnePlus", "oneplus"),
    ("Xiaomi", "xiaomi"), ("Redmi", "redmi"), ("Realme", "realme"), ("Google Pixel", "google-pixel"),
    ("Motorola", "motorola"), ("iQOO", "iqoo"), ("Nothing", "nothing"), ("Infinix", "infinix"),
    ("Lenovo", "lenovo"), ("Other", "other"),
]

CATEGORIES = {
    Department.mobiles.value: [("Smartphones", "smartphones")],
    Department.accessories.value: [
        ("Mobile Covers", "mobile-covers"), ("Screen Protectors", "screen-protectors"),
        ("Camera Lens Protectors", "camera-lens-protectors"), ("Front & Back Skins", "front-back-skins"),
        ("UV Screen Protectors", "uv-screen-protectors"), ("Charging Cables", "charging-cables"),
        ("Adapters", "adapters"), ("Fast Chargers", "fast-chargers"), ("Power Banks", "power-banks"),
        ("Wireless Chargers", "wireless-chargers"), ("OTG Devices", "otg-devices"),
    ],
    Department.gadgets.value: [
        ("Smartwatches", "smartwatches"), ("Fitness Bands", "fitness-bands"),
        ("Bluetooth Earbuds", "bluetooth-earbuds"), ("Headphones", "headphones"),
        ("Bluetooth Speakers", "bluetooth-speakers"), ("Selfie Sticks", "selfie-sticks"), ("Tripods", "tripods"),
        ("Ring Lights", "ring-lights"), ("Gaming Accessories", "gaming-accessories"),
        ("Microphones", "microphones"), ("Portable Gadgets", "portable-gadgets"),
    ],
}

SERVICE_CATEGORIES = [
    ("Screen Replacement", "screen-replacement"), ("Battery Replacement", "battery-replacement"),
    ("Charging Port Repair", "charging-port-repair"), ("Speaker & Microphone Repair", "speaker-microphone-repair"),
    ("Camera Repair", "camera-repair"), ("Software & Troubleshooting", "software-troubleshooting"),
    ("Water Damage Assessment", "water-damage-assessment"), ("Mobile Diagnostics", "mobile-diagnostics"),
    ("General Servicing", "general-servicing"),
]


def seed_reference(db) -> dict[str, int]:
    created = {"brands": 0, "categories": 0, "service_categories": 0, "settings": 0}

    existing = {b.slug: b for b in db.scalars(select(Brand)).all()}
    by_name = {b.name.lower(): b for b in existing.values()}
    for order, (name, slug) in enumerate(BRANDS):
        brand = existing.get(slug) or by_name.get(name.lower())
        if brand is None:
            db.add(Brand(name=name, slug=slug, sort_order=order))
            created["brands"] += 1
        else:
            brand.name, brand.slug, brand.sort_order = name, slug, order

    existing_cats = {c.slug: c for c in db.scalars(select(Category)).all()}
    for department, entries in CATEGORIES.items():
        for order, (name, slug) in enumerate(entries):
            cat = existing_cats.get(slug)
            if cat is None:
                db.add(Category(name=name, slug=slug, department=department, sort_order=order))
                created["categories"] += 1
            else:
                cat.name, cat.department, cat.sort_order = name, department, order

    existing_services = {s.slug: s for s in db.scalars(select(ServiceCategory)).all()}
    services_by_name = {s.name.lower(): s for s in existing_services.values()}
    for order, (name, slug) in enumerate(SERVICE_CATEGORIES):
        service = existing_services.get(slug) or services_by_name.get(name.lower())
        if service is None:
            db.add(ServiceCategory(name=name, slug=slug, sort_order=order))
            created["service_categories"] += 1
        else:
            service.name, service.slug, service.sort_order = name, slug, order

    # Store settings: write defaults only for keys that do not exist yet (never overwrite admin edits).
    for key, default in settings_store.DEFAULTS.items():
        if db.get(StoreSetting, key) is None:
            db.add(StoreSetting(key=key, value=default))
            created["settings"] += 1

    db.commit()
    return created


def main() -> None:
    db = SessionLocal()
    try:
        result = seed_reference(db)
        print("Reference data seeded:", result)
    finally:
        db.close()


if __name__ == "__main__":
    main()
