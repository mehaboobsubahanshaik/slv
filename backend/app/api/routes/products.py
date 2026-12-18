from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import and_, exists, func, or_, select
from sqlalchemy.orm import Session

from app.core.deps import CurrentUser, DbSession
from app.models.catalogue import Brand, Category
from app.models.enums import PUBLIC_PRODUCT_STATUSES, OrderStatus, ProductStatus
from app.models.order import Order, OrderItem
from app.models.product import Inventory, Product, ProductVariant, Review
from app.schemas.common import Page
from app.schemas.product import (
    ProductCompareOut,
    ProductDetail,
    ProductListItem,
    RatingSummary,
    ReviewIn,
    ReviewOut,
    VariantOut,
)

router = APIRouter(prefix="/api/products", tags=["products"])

SORTS = ("latest", "popular", "price_asc", "price_desc")


def price_subquery():
    """Per product: the display price (default variant, else cheapest), best saving and sellable stock."""
    return (
        select(
            ProductVariant.product_id.label("product_id"),
            func.coalesce(
                func.min(ProductVariant.price).filter(ProductVariant.is_default.is_(True)),
                func.min(ProductVariant.price),
            ).label("display_price"),
            func.max(ProductVariant.mrp - ProductVariant.price).label("best_saving"),
            func.coalesce(func.sum(Inventory.quantity - Inventory.reserved), 0).label("stock"),
        )
        .outerjoin(Inventory, Inventory.variant_id == ProductVariant.id)
        .where(ProductVariant.is_active.is_(True))
        .group_by(ProductVariant.product_id)
        .subquery("pv")
    )


def build_listing(
    db: Session,
    *,
    statuses: tuple[str, ...] | list[str] | None = PUBLIC_PRODUCT_STATUSES,
    include_archived: bool = False,
    department: str | None = None,
    brand: str | None = None,
    category: str | None = None,
    q: str | None = None,
    min_price: float | None = None,
    max_price: float | None = None,
    in_stock: bool | None = None,
    offers: bool | None = None,
    featured: bool | None = None,
    new_arrivals: bool | None = None,
    is_demo: bool | None = None,
    sort: str = "latest",
    page: int = 1,
    page_size: int = 24,
) -> tuple[list[Product], int]:
    pv = price_subquery()
    conditions = []
    if statuses:
        conditions.append(Product.status.in_(list(statuses)))
    if not include_archived:
        conditions.append(Product.archived_at.is_(None))
    if department:
        conditions.append(Product.department == department)
    if brand:
        slugs = [s.strip().lower() for s in brand.split(",") if s.strip()]
        conditions.append(Product.brand_id.in_(select(Brand.id).where(Brand.slug.in_(slugs))))
    if category:
        slugs = [s.strip().lower() for s in category.split(",") if s.strip()]
        conditions.append(Product.category_id.in_(select(Category.id).where(Category.slug.in_(slugs))))
    if q and q.strip():
        for term in q.strip().split()[:6]:
            like = f"%{term}%"
            conditions.append(
                or_(
                    Product.name.ilike(like),
                    Product.model.ilike(like),
                    Product.description.ilike(like),
                    Product.brand_id.in_(select(Brand.id).where(Brand.name.ilike(like))),
                    Product.category_id.in_(select(Category.id).where(Category.name.ilike(like))),
                )
            )
    if min_price is not None:
        conditions.append(pv.c.display_price >= min_price)
    if max_price is not None:
        conditions.append(pv.c.display_price <= max_price)
    if in_stock:
        conditions.append(and_(Product.status == ProductStatus.available.value, pv.c.stock > 0))
    if offers:
        conditions.append(pv.c.best_saving > 0)
    if featured:
        conditions.append(Product.is_featured.is_(True))
    if new_arrivals:
        conditions.append(Product.is_new_arrival.is_(True))
    if is_demo is not None:
        conditions.append(Product.is_demo.is_(is_demo))

    base = select(Product).outerjoin(pv, pv.c.product_id == Product.id).where(*conditions)
    total = db.scalar(select(func.count()).select_from(base.with_only_columns(Product.id).subquery())) or 0

    order = {
        "latest": (Product.created_at.desc(), Product.id.desc()),
        "popular": (Product.units_sold.desc(), Product.is_featured.desc(), Product.id.desc()),
        "price_asc": (pv.c.display_price.asc().nulls_last(), Product.id.desc()),
        "price_desc": (pv.c.display_price.desc().nulls_last(), Product.id.desc()),
    }.get(sort, (Product.created_at.desc(), Product.id.desc()))
    items = db.scalars(base.order_by(*order).offset((page - 1) * page_size).limit(page_size)).unique().all()
    return list(items), total


def get_product_or_404(db: Session, key: str, public_only: bool = True) -> Product:
    stmt = select(Product)
    stmt = stmt.where(Product.id == int(key)) if key.isdigit() else stmt.where(Product.slug == key.lower())
    product = db.scalars(stmt).unique().first()
    if product is None or (
        public_only and (product.status not in PUBLIC_PRODUCT_STATUSES or product.archived_at is not None)
    ):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Product not found")
    return product


def rating_summary(db: Session, product_id: int) -> RatingSummary:
    avg, count = db.execute(
        select(func.avg(Review.rating), func.count(Review.id)).where(
            Review.product_id == product_id, Review.is_approved.is_(True)
        )
    ).one()
    return RatingSummary(average=round(float(avg), 1) if avg is not None else None, count=count or 0)


def to_detail(db: Session, product: Product, with_related: bool = True) -> ProductDetail:
    detail = ProductDetail.model_validate(product)
    detail.variants = [VariantOut.model_validate(v) for v in product.active_variants]
    detail.rating = rating_summary(db, product.id)
    if with_related:
        conditions = [
            Product.id != product.id,
            Product.status.in_(PUBLIC_PRODUCT_STATUSES),
            Product.archived_at.is_(None),
            Product.department == product.department,
        ]
        if product.category_id:
            conditions.append(or_(Product.category_id == product.category_id, Product.brand_id == product.brand_id))
        related = db.scalars(
            select(Product).where(*conditions).order_by(Product.units_sold.desc(), Product.id.desc()).limit(6)
        ).unique().all()
        detail.related = [ProductListItem.model_validate(p) for p in related]
    return detail


@router.get("", response_model=Page[ProductListItem], summary="Browse / search / filter products")
def list_products(
    db: DbSession,
    department: str | None = Query(None, pattern="^(mobiles|accessories|gadgets)$"),
    brand: str | None = Query(None, description="Brand slug (comma-separate for several)"),
    category: str | None = Query(None, description="Category slug (comma-separate for several)"),
    q: str | None = Query(None, max_length=100),
    min_price: float | None = Query(None, ge=0),
    max_price: float | None = Query(None, ge=0),
    in_stock: bool | None = None,
    offers: bool | None = None,
    featured: bool | None = None,
    new_arrivals: bool | None = None,
    sort: str = Query("latest", pattern="^(latest|popular|price_asc|price_desc)$"),
    page: int = Query(1, ge=1),
    page_size: int = Query(24, ge=1, le=60),
):
    items, total = build_listing(
        db, department=department, brand=brand, category=category, q=q, min_price=min_price,
        max_price=max_price, in_stock=in_stock, offers=offers, featured=featured,
        new_arrivals=new_arrivals, sort=sort, page=page, page_size=page_size,
    )
    return Page[ProductListItem](
        items=[ProductListItem.model_validate(p) for p in items], total=total, page=page, page_size=page_size
    )


@router.get("/compare", response_model=ProductCompareOut, summary="Compare up to 4 products side by side")
def compare_products(db: DbSession, ids: str = Query(..., description="Comma-separated product ids or slugs")):
    keys = [k.strip() for k in ids.split(",") if k.strip()][:4]
    if len(keys) < 2:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Choose at least two products to compare")
    products = [get_product_or_404(db, key) for key in keys]
    spec_keys: list[str] = []
    for p in products:
        for key in (p.specs or {}).keys():
            if key not in spec_keys:
                spec_keys.append(key)
    return ProductCompareOut(products=[to_detail(db, p, with_related=False) for p in products], spec_keys=spec_keys)


@router.get("/{key}", response_model=ProductDetail, summary="Product detail by slug or id")
def get_product(key: str, db: DbSession):
    return to_detail(db, get_product_or_404(db, key))


@router.get("/{key}/reviews", response_model=list[ReviewOut])
def list_reviews(key: str, db: DbSession):
    product = get_product_or_404(db, key)
    return db.scalars(
        select(Review)
        .where(Review.product_id == product.id, Review.is_approved.is_(True))
        .order_by(Review.id.desc())
        .limit(100)
    ).all()


@router.post("/{key}/reviews", response_model=ReviewOut, status_code=status.HTTP_201_CREATED)
def create_review(key: str, payload: ReviewIn, user: CurrentUser, db: DbSession):
    """Only customers with a delivered order containing this product may review it."""
    product = get_product_or_404(db, key)
    order_id = db.scalar(
        select(Order.id)
        .join(OrderItem, OrderItem.order_id == Order.id)
        .where(
            Order.user_id == user.id,
            Order.status == OrderStatus.delivered.value,
            OrderItem.product_id == product.id,
        )
        .limit(1)
    )
    if order_id is None:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, "You can review a product after it has been delivered to you"
        )
    review = db.scalars(select(Review).where(Review.product_id == product.id, Review.user_id == user.id)).first()
    if review is None:
        review = Review(product_id=product.id, user_id=user.id, order_id=order_id)
        db.add(review)
    review.rating, review.title, review.body = payload.rating, payload.title, payload.body
    db.commit()
    db.refresh(review)
    return review


__all__ = ["router", "build_listing", "get_product_or_404", "to_detail", "exists"]
