"""Clearly-labelled DEMO catalogue so the storefront can be shown before real stock is entered.

    python -m app.seed_demo            # add demo items (skips if they already exist)
    python -m app.seed_demo --reset    # remove and re-create demo items
    python -m app.seed_demo --purge    # remove every demo product / combo / coupon

Every row is flagged is_demo=true, named "… Demo …" and described as a sample. Prices, stock and
specifications are placeholders, NOT the shop's real data. No images, reviews or ratings are created.
"""
import sys
from decimal import Decimal

from sqlalchemy import delete, func, select

from app.core.db import SessionLocal
from app.core.utils import slugify
from app.models.catalogue import Brand, Category
from app.models.commerce import Combo, ComboItem, Coupon
from app.models.enums import Department, DiscountType, ProductStatus
from app.models.product import Inventory, Product, ProductSource, ProductVariant
from app.seed import seed_reference

DEMO_DESCRIPTION = "Sample item for demonstration only — not actual SLV stock or pricing."
DEMO_WARRANTY = "Demo entry — warranty terms are set by the shop for real products."

# brand slug -> sample base price (round numbers, purely illustrative)
DEMO_PHONES = [
    ("apple", 60000), ("samsung", 25000), ("vivo", 18000), ("oppo", 17000), ("oneplus", 30000),
    ("xiaomi", 22000), ("redmi", 12000), ("realme", 13000), ("google-pixel", 45000), ("motorola", 15000),
    ("iqoo", 20000), ("nothing", 28000), ("infinix", 10000), ("lenovo", 9000),
]
PHONE_VARIANTS = [("6GB", "128GB", "Black", 0), ("8GB", "128GB", "Blue", 2000), ("8GB", "256GB", "Black", 4000)]

# (category slug, name, mrp, price, colours, stock)
DEMO_ACCESSORIES = [
    ("mobile-covers", "Demo Silicone Mobile Cover", 400, 300, ["Black", "Blue", "Clear"], 25),
    ("mobile-covers", "Demo Rugged Armour Cover", 600, 500, ["Black"], 12),
    ("screen-protectors", "Demo Tempered Glass Screen Protector", 300, 200, [None], 40),
    ("camera-lens-protectors", "Demo Camera Lens Protector", 250, 200, [None], 30),
    ("front-back-skins", "Demo Front & Back Skin", 500, 400, ["Matte Black", "Carbon"], 15),
    ("uv-screen-protectors", "Demo UV Curved Screen Protector", 800, 700, [None], 10),
    ("charging-cables", "Demo USB-C Charging Cable 1m", 300, 250, ["White", "Black"], 35),
    ("adapters", "Demo 12W Charging Adapter", 500, 400, ["White"], 20),
    ("fast-chargers", "Demo 25W Fast Charger", 1000, 800, ["White"], 18),
    ("fast-chargers", "Demo 65W Fast Charger", 2000, 1500, ["Black"], 8),
    ("power-banks", "Demo 10000mAh Power Bank", 1500, 1200, ["Black", "Blue"], 14),
    ("wireless-chargers", "Demo 15W Wireless Charger", 1500, 1500, ["Black"], 9),
    ("otg-devices", "Demo USB-C OTG Adapter", 300, 200, [None], 22),
]
DEMO_GADGETS = [
    ("smartwatches", "Demo Smartwatch", 3000, 2500, ["Black", "Silver"], 10),
    ("fitness-bands", "Demo Fitness Band", 2000, 1500, ["Black"], 12),
    ("bluetooth-earbuds", "Demo Bluetooth Earbuds", 2000, 1500, ["White", "Black"], 16),
    ("bluetooth-earbuds", "Demo Bluetooth Earbuds Pro", 4000, 3500, ["Black"], 0),  # shows the out-of-stock state
    ("headphones", "Demo Wireless Headphones", 2500, 2000, ["Black"], 7),
    ("bluetooth-speakers", "Demo Bluetooth Speaker", 2000, 1800, ["Black", "Red"], 9),
    ("selfie-sticks", "Demo Selfie Stick", 500, 400, ["Black"], 15),
    ("tripods", "Demo Mobile Tripod", 800, 600, ["Black"], 11),
    ("ring-lights", "Demo 10-inch Ring Light", 1000, 900, [None], 6),
    ("gaming-accessories", "Demo Mobile Gaming Triggers", 500, 400, [None], 13),
    ("microphones", "Demo Collar Microphone", 600, 500, [None], 10),
    ("portable-gadgets", "Demo Portable Mini Fan", 400, 300, ["White", "Blue"], 20),
]
FEATURED = {"Demo 25W Fast Charger", "Demo Smartwatch", "Demo Bluetooth Earbuds", "Demo 10000mAh Power Bank"}
NEW_ARRIVALS = {"Demo UV Curved Screen Protector", "Demo Bluetooth Earbuds Pro", "Demo 65W Fast Charger"}


def purge_demo(db) -> dict[str, int]:
    """Delete all demo rows. Variants, stock, cart lines and wishlist entries go with them (FK cascades);
    past demo orders keep their own item snapshots."""
    combos = db.execute(delete(Combo).where(Combo.is_demo.is_(True))).rowcount or 0
    coupons = db.execute(delete(Coupon).where(Coupon.is_demo.is_(True))).rowcount or 0
    products = db.execute(delete(Product).where(Product.is_demo.is_(True))).rowcount or 0
    db.flush()
    db.expire_all()
    return {"products": products, "combos": combos, "coupons": coupons}


def _product(name, department, brand, category, specs, featured=False, new=False) -> Product:
    slug = slugify(name)
    if not slug.startswith("demo-"):
        slug = f"demo-{slug}"
    product = Product(
        name=name, slug=slug, department=department, brand_id=brand.id if brand else None,
        category_id=category.id if category else None, description=DEMO_DESCRIPTION, specs=specs,
        warranty=DEMO_WARRANTY, status=ProductStatus.available.value, is_demo=True,
        is_featured=featured, is_new_arrival=new,
    )
    product.sources.append(ProductSource(source_type="admin", source_name="demo seed", verified=False))
    return product


def _variant(sku, mrp, price, stock, colour=None, ram=None, storage=None, default=False) -> ProductVariant:
    variant = ProductVariant(
        sku=sku, colour=colour, ram=ram, storage=storage, mrp=Decimal(mrp), price=Decimal(price), is_default=default,
    )
    variant.inventory = Inventory(quantity=stock, low_stock_threshold=3)
    return variant


def seed_demo(db) -> dict[str, int]:
    seed_reference(db)  # demo items hang off the reference brands / categories
    brands = {b.slug: b for b in db.scalars(select(Brand)).all()}
    categories = {c.slug: c for c in db.scalars(select(Category)).all()}
    products: list[Product] = []

    for index, (brand_slug, base) in enumerate(DEMO_PHONES):
        brand = brands[brand_slug]
        name = f"{brand.name} Demo Phone 5G"
        product = _product(
            name, Department.mobiles.value, brand, categories["smartphones"],
            specs={
                "Processor": "Sample octa-core processor",
                "Display": "Sample 6.5-inch display",
                "Camera": "Sample 50 MP rear camera",
                "Battery": "Sample 5000 mAh battery",
                "Charging": "Sample fast charging",
                "Operating system": "Sample OS",
                "Network": "5G (sample)",
                "Note": "Placeholder specifications for the demo — not a real model.",
            },
            featured=index in (0, 1, 4), new=index in (2, 8, 11),
        )
        discounted = index % 3 == 0
        for v_index, (ram, storage, colour, extra) in enumerate(PHONE_VARIANTS):
            price = base + extra
            mrp = price + 2000 if discounted else price
            product.variants.append(
                _variant(f"DEMO-PH-{brand_slug.upper()}-{v_index + 1}", mrp, price, 5 + (index + v_index) % 6,
                         colour=colour, ram=ram, storage=storage, default=v_index == 0)
            )
        products.append(product)

    other = brands.get("other")
    for department, rows, prefix in (
        (Department.accessories.value, DEMO_ACCESSORIES, "AC"),
        (Department.gadgets.value, DEMO_GADGETS, "GD"),
    ):
        for index, (category_slug, name, mrp, price, colours, stock) in enumerate(rows):
            product = _product(
                name, department, other, categories[category_slug],
                specs={"Note": "Placeholder details for the demo — not a real product."},
                featured=name in FEATURED, new=name in NEW_ARRIVALS,
            )
            if stock == 0:
                product.status = ProductStatus.out_of_stock.value
            for c_index, colour in enumerate(colours):
                product.variants.append(
                    _variant(f"DEMO-{prefix}-{index + 1:02d}-{c_index + 1}", mrp, price, stock, colour=colour,
                             default=c_index == 0)
                )
            products.append(product)

    db.add_all(products)
    db.flush()
    by_name = {p.name: p for p in products}

    def first_variant(name: str) -> ProductVariant:
        return by_name[name].variants[0]

    combo_phone = Combo(
        name="Demo Combo: Phone + Cover + Screen Protector", slug="demo-combo-phone-cover-screen-protector",
        description="Sample bundle for demonstration only — not an actual SLV offer.",
        discount_type=DiscountType.percent.value, discount_value=Decimal("10"), is_demo=True,
    )
    for name in ("Samsung Demo Phone 5G", "Demo Silicone Mobile Cover", "Demo Tempered Glass Screen Protector"):
        combo_phone.items.append(ComboItem(variant_id=first_variant(name).id, quantity=1))
    combo_audio = Combo(
        name="Demo Combo: Earbuds + Smartwatch", slug="demo-combo-earbuds-smartwatch",
        description="Sample bundle for demonstration only — not an actual SLV offer.",
        discount_type=DiscountType.fixed.value, discount_value=Decimal("300"), is_demo=True,
    )
    for name in ("Demo Bluetooth Earbuds", "Demo Smartwatch"):
        combo_audio.items.append(ComboItem(variant_id=first_variant(name).id, quantity=1))
    coupon = Coupon(
        code="DEMO10", description="Demo coupon — 10% off orders above ₹1,000 (sample only)",
        discount_type=DiscountType.percent.value, discount_value=Decimal("10"),
        min_order_amount=Decimal("1000"), max_discount=Decimal("500"), is_demo=True,
    )
    db.add_all([combo_phone, combo_audio, coupon])
    db.commit()
    return {"products": len(products), "variants": sum(len(p.variants) for p in products), "combos": 2, "coupons": 1}


def main() -> None:
    args = set(sys.argv[1:])
    db = SessionLocal()
    try:
        if "--purge" in args:
            result = purge_demo(db)
            db.commit()
            print("Demo data removed:", result)
            return
        existing = db.scalar(select(func.count(Product.id)).where(Product.is_demo.is_(True))) or 0
        if existing and "--reset" not in args:
            print(f"{existing} demo products already exist — nothing to do (use --reset to re-create them).")
            return
        if existing:
            purge_demo(db)
            db.commit()
        print("Demo data seeded (all flagged is_demo):", seed_demo(db))
    finally:
        db.close()


if __name__ == "__main__":
    main()
