"""Test setup.

Tests run against the same Neon database as the app but inside an isolated Postgres schema
(`slv_test`, via SQLAlchemy's schema_translate_map), created at session start and dropped at the
end — the real tables are never touched. External services (maps, Razorpay, catalogue API) are mocked.
"""
import os
import uuid
from decimal import Decimal

# Must be set before the app (and its settings / engine) is imported.
os.environ.update(
    {
        "DB_SCHEMA": "slv_test",
        "ENVIRONMENT": "test",
        "ALLOW_DEV_LOGIN": "true",
        "ADMIN_EMAILS": "admin@test.slv",
        "RATE_LIMIT_ENABLED": "false",
        "SCHEDULER_ENABLED": "false",
        "DELIVERY_PROVIDER": "none",
        "GOOGLE_CLIENT_ID": "",
        "GOOGLE_MAPS_API_KEY": "",
        "RAZORPAY_KEY_ID": "rzp_test_dummy",
        "RAZORPAY_KEY_SECRET": "dummy_key_secret",
        "RAZORPAY_WEBHOOK_SECRET": "dummy_webhook_secret",
        "GSMARENA_API_KEY": "",
        "CRON_SECRET": "cron-test-secret",
        "CLOUDINARY_URL": "",
        "SMTP_HOST": "",
        "PUBLIC_BASE_URL": "http://testserver",
    }
)

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import select  # noqa: E402
from sqlalchemy.schema import CreateSchema, DropSchema  # noqa: E402

from app.core import db as db_module  # noqa: E402
from app.core.config import settings  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Base  # noqa: E402
from app.models.catalogue import Brand, Category  # noqa: E402
from app.models.enums import ProductStatus  # noqa: E402
from app.models.product import Inventory, Product, ProductVariant  # noqa: E402
from app.seed import seed_reference  # noqa: E402

TEST_SCHEMA = "slv_test"


@pytest.fixture(scope="session", autouse=True)
def _schema():
    assert settings.DB_SCHEMA == TEST_SCHEMA, "tests must never run against the real tables"
    raw = db_module._engine
    with raw.begin() as conn:
        conn.execute(DropSchema(TEST_SCHEMA, cascade=True, if_exists=True))
        conn.execute(CreateSchema(TEST_SCHEMA))
    Base.metadata.create_all(db_module.engine)
    session = db_module.SessionLocal()
    try:
        seed_reference(session)
    finally:
        session.close()
    yield
    db_module.engine.dispose()
    with raw.begin() as conn:
        conn.execute(DropSchema(TEST_SCHEMA, cascade=True, if_exists=True))


@pytest.fixture(scope="session")
def client(_schema):
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def db():
    session = db_module.SessionLocal()
    try:
        yield session
    finally:
        session.rollback()
        session.close()


def unique(prefix: str = "t") -> str:
    return f"{prefix}{uuid.uuid4().hex[:10]}"


def login(client: TestClient, email: str | None = None, name: str = "Test User") -> dict:
    email = email or f"{unique('user')}@example.com"
    r = client.post("/api/auth/dev-login", json={"email": email, "name": name})
    assert r.status_code == 200, r.text
    data = r.json()
    return {"Authorization": f"Bearer {data['access_token']}", "_email": email, "_id": str(data["user"]["id"])}


def auth(headers: dict) -> dict:
    return {"Authorization": headers["Authorization"]}


def customer(client: TestClient, phone: str = "9876543210") -> dict:
    headers = login(client)
    r = client.put("/api/customers/profile", json={"phone": phone}, headers=auth(headers))
    assert r.status_code == 200, r.text
    return headers


def admin(client: TestClient) -> dict:
    return login(client, "admin@test.slv", "Test Admin")


def make_product(
    price: float = 1000,
    mrp: float | None = None,
    stock: int = 5,
    department: str = "accessories",
    category_slug: str = "fast-chargers",
    brand_slug: str = "other",
    status: str = ProductStatus.available.value,
    name: str | None = None,
    is_demo: bool = False,
) -> dict:
    """Create a product with one variant directly in the DB. Returns ids."""
    session = db_module.SessionLocal()
    try:
        tag = unique("p")
        brand = session.scalars(select(Brand).where(Brand.slug == brand_slug)).first()
        category = session.scalars(select(Category).where(Category.slug == category_slug)).first()
        product = Product(
            name=name or f"Test Product {tag}", slug=f"test-{tag}", department=department,
            brand_id=brand.id, category_id=category.id, description="test", specs={"Key": "Value"},
            status=status, is_demo=is_demo,
        )
        variant = ProductVariant(
            sku=f"SKU-{tag}", colour="Black", mrp=Decimal(str(mrp if mrp is not None else price)),
            price=Decimal(str(price)), is_default=True,
        )
        variant.inventory = Inventory(quantity=stock, low_stock_threshold=2)
        product.variants.append(variant)
        session.add(product)
        session.commit()
        return {"product_id": product.id, "variant_id": variant.id, "slug": product.slug, "sku": variant.sku}
    finally:
        session.close()


def stock_of(variant_id: int) -> int:
    session = db_module.SessionLocal()
    try:
        return session.scalars(select(Inventory.quantity).where(Inventory.variant_id == variant_id)).one()
    finally:
        session.close()
