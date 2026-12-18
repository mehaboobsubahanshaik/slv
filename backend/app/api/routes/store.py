from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.deps import DbSession
from app.core.utils import now_utc
from app.models.catalogue import Brand, Category, ServiceCategory
from app.models.commerce import Banner, Combo, Coupon
from app.models.enums import PUBLIC_PRODUCT_STATUSES
from app.models.product import Product
from app.schemas.catalogue import BannerOut, BrandOut, CategoryOut, ServiceCategoryOut
from app.schemas.misc import StoreOut
from app.services import delivery as delivery_service
from app.services import orders as order_service
from app.services import settings_store

router = APIRouter(prefix="/api", tags=["store"])


def has_demo_data(db: Session) -> bool:
    return bool(
        db.scalar(select(Product.id).where(Product.is_demo.is_(True)).limit(1))
        or db.scalar(select(Combo.id).where(Combo.is_demo.is_(True)).limit(1))
        or db.scalar(select(Coupon.id).where(Coupon.is_demo.is_(True)).limit(1))
    )


def _product_counts(db: Session, column) -> dict[int, int]:
    rows = db.execute(
        select(column, func.count(Product.id))
        .where(Product.status.in_(PUBLIC_PRODUCT_STATUSES), Product.archived_at.is_(None), column.is_not(None))
        .group_by(column)
    ).all()
    return {row[0]: row[1] for row in rows}


@router.get("/health", tags=["meta"])
def health():
    return {"status": "ok", "service": "slv-backend", "environment": settings.ENVIRONMENT}


@router.get("/store", response_model=StoreOut, summary="Public shop information and configuration")
def store(db: DbSession):
    cfg = settings_store.get_all(db)
    info, delivery = cfg["store_info"], cfg["delivery"]
    provider = delivery_service.get_provider()
    return StoreOut(
        business_name=info["business_name"],
        brand_name=info["brand_name"],
        address=info["address"],
        phones=info.get("phones") or [],
        whatsapp=info.get("whatsapp"),
        email=info.get("email"),
        maps_url=info.get("maps_url"),
        hours=info.get("hours"),
        delivery={
            "enabled": bool(delivery.get("enabled", True)),
            "provider_ready": provider.ready(),
            "slabs": delivery.get("slabs") or [],
            "beyond_last_slab": delivery.get("beyond_last_slab") or {},
            "note": delivery.get("note"),
        },
        payment_methods=order_service.payment_methods(db),
        services=cfg["services"],
        policies={k: (v or "") for k, v in (cfg["policies"] or {}).items()},
        faqs=cfg["faqs"] or [],
        has_demo_data=has_demo_data(db),
        google_login_enabled=bool(settings.GOOGLE_CLIENT_ID),
        dev_login_enabled=settings.dev_login_enabled,
    )


@router.get("/brands", response_model=list[BrandOut])
def list_brands(db: DbSession, with_products: bool = Query(False, description="Only brands that have listed products")):
    counts = _product_counts(db, Product.brand_id)
    brands = db.scalars(select(Brand).where(Brand.is_active.is_(True)).order_by(Brand.sort_order, Brand.name)).all()
    out = []
    for b in brands:
        count = counts.get(b.id, 0)
        if with_products and not count:
            continue
        item = BrandOut.model_validate(b)
        item.product_count = count
        out.append(item)
    return out


@router.get("/brands/{slug}", response_model=BrandOut)
def get_brand(slug: str, db: DbSession):
    brand = db.scalars(select(Brand).where(Brand.slug == slug.lower())).first()
    if brand is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Brand not found")
    item = BrandOut.model_validate(brand)
    item.product_count = _product_counts(db, Product.brand_id).get(brand.id, 0)
    return item


@router.get("/categories", response_model=list[CategoryOut])
def list_categories(db: DbSession, department: str | None = Query(None, pattern="^(mobiles|accessories|gadgets)$")):
    counts = _product_counts(db, Product.category_id)
    stmt = select(Category).where(Category.is_active.is_(True))
    if department:
        stmt = stmt.where(Category.department == department)
    out = []
    for c in db.scalars(stmt.order_by(Category.department, Category.sort_order, Category.name)).all():
        item = CategoryOut.model_validate(c)
        item.product_count = counts.get(c.id, 0)
        out.append(item)
    return out


@router.get("/service-categories", response_model=list[ServiceCategoryOut])
def list_service_categories(db: DbSession):
    return db.scalars(
        select(ServiceCategory)
        .where(ServiceCategory.is_active.is_(True))
        .order_by(ServiceCategory.sort_order, ServiceCategory.name)
    ).all()


@router.get("/banners", response_model=list[BannerOut])
def list_banners(db: DbSession, placement: str | None = None):
    now = now_utc()
    stmt = select(Banner).where(
        Banner.is_active.is_(True),
        or_(Banner.starts_at.is_(None), Banner.starts_at <= now),
        or_(Banner.ends_at.is_(None), Banner.ends_at >= now),
    )
    if placement:
        stmt = stmt.where(Banner.placement == placement)
    return db.scalars(stmt.order_by(Banner.sort_order, Banner.id)).all()
