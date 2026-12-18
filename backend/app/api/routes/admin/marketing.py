from fastapi import APIRouter, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select

from app.api.routes.admin.products import unique_slug
from app.core.deps import AdminUserDep, DbSession, StaffUser
from app.core.utils import money
from app.models.commerce import Banner, Combo, ComboItem, Coupon
from app.models.product import ProductVariant, Review
from app.schemas.catalogue import BannerIn, BannerOut
from app.schemas.commerce import ComboIn, ComboOut, CouponIn, CouponOut
from app.schemas.common import Message, Page
from app.schemas.product import ReviewOut
from app.services import audit, notifications
from app.services import cart as cart_service

router = APIRouter(prefix="/api/admin", tags=["admin: marketing"])


# ------------------------------------------------------------------ combos
def _combo_out(db, combo: Combo) -> dict:
    cart_service.preload_products(db, {ci.variant.product_id for ci in combo.items})
    return cart_service.combo_out(combo)


def _apply_combo(db, combo: Combo, payload: ComboIn) -> None:
    variant_ids = [i.variant_id for i in payload.items]
    if len(set(variant_ids)) != len(variant_ids):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Each product variant can appear only once in a combo")
    found = {v.id: v for v in db.scalars(select(ProductVariant).where(ProductVariant.id.in_(variant_ids))).all()}
    if len(found) != len(variant_ids):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "One or more variants were not found")
    if payload.discount_type == "percent" and payload.discount_value > 90:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Percentage discount cannot exceed 90%")
    base = sum(found[i.variant_id].price * i.quantity for i in payload.items)
    if payload.discount_type == "fixed" and money(payload.discount_value) >= base:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Fixed discount must be less than the combo's total price")
    combo.name = payload.name.strip()
    combo.description = payload.description
    combo.discount_type = payload.discount_type
    combo.discount_value = money(payload.discount_value)
    combo.is_active = payload.is_active
    combo.starts_at, combo.ends_at = payload.starts_at, payload.ends_at
    combo.items.clear()
    db.flush()
    for item in payload.items:
        ci = ComboItem(variant_id=item.variant_id, quantity=item.quantity)
        ci.variant = found[item.variant_id]
        combo.items.append(ci)


@router.get("/combos", response_model=list[ComboOut])
def admin_list_combos(user: AdminUserDep, db: DbSession):
    combos = db.scalars(select(Combo).order_by(Combo.id.desc())).unique().all()
    cart_service.preload_products(db, {ci.variant.product_id for c in combos for ci in c.items})
    return [cart_service.combo_out(c) for c in combos]


@router.post("/combos", response_model=ComboOut, status_code=status.HTTP_201_CREATED)
def admin_create_combo(payload: ComboIn, request: Request, user: AdminUserDep, db: DbSession):
    combo = Combo(name=payload.name, slug=unique_slug(db, Combo, payload.slug or payload.name))
    db.add(combo)
    _apply_combo(db, combo, payload)
    db.flush()
    audit.record(db, user, "combo.create", "combo", combo.id, {"name": combo.name}, request)
    db.commit()
    return _combo_out(db, combo)


@router.put("/combos/{combo_id}", response_model=ComboOut)
def admin_update_combo(combo_id: int, payload: ComboIn, request: Request, user: AdminUserDep, db: DbSession):
    combo = db.get(Combo, combo_id)
    if combo is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Combo not found")
    if payload.slug:
        combo.slug = unique_slug(db, Combo, payload.slug, exclude_id=combo.id)
    _apply_combo(db, combo, payload)
    audit.record(db, user, "combo.update", "combo", combo.id, {"name": combo.name}, request)
    db.commit()
    return _combo_out(db, combo)


@router.delete("/combos/{combo_id}", response_model=Message)
def admin_delete_combo(combo_id: int, request: Request, user: AdminUserDep, db: DbSession):
    combo = db.get(Combo, combo_id)
    if combo is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Combo not found")
    audit.record(db, user, "combo.delete", "combo", combo.id, {"name": combo.name}, request)
    db.delete(combo)
    db.commit()
    return Message(message="Combo deleted")


# ------------------------------------------------------------------ coupons
@router.get("/coupons", response_model=list[CouponOut])
def admin_list_coupons(user: AdminUserDep, db: DbSession):
    return db.scalars(select(Coupon).order_by(Coupon.id.desc())).all()


def _apply_coupon(coupon: Coupon, payload: CouponIn) -> None:
    if payload.discount_type == "percent" and payload.discount_value > 90:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Percentage discount cannot exceed 90%")
    if payload.starts_at and payload.ends_at and payload.ends_at <= payload.starts_at:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "End date must be after the start date")
    coupon.code = payload.code
    coupon.description = payload.description
    coupon.discount_type = payload.discount_type
    coupon.discount_value = money(payload.discount_value)
    coupon.min_order_amount = money(payload.min_order_amount)
    coupon.max_discount = money(payload.max_discount) if payload.max_discount is not None else None
    coupon.usage_limit = payload.usage_limit
    coupon.starts_at, coupon.ends_at = payload.starts_at, payload.ends_at
    coupon.is_active = payload.is_active


@router.post("/coupons", response_model=CouponOut, status_code=status.HTTP_201_CREATED)
def admin_create_coupon(payload: CouponIn, request: Request, user: AdminUserDep, db: DbSession):
    if db.scalar(select(Coupon.id).where(Coupon.code == payload.code)) is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "A coupon with this code already exists")
    coupon = Coupon()
    _apply_coupon(coupon, payload)
    db.add(coupon)
    db.flush()
    audit.record(db, user, "coupon.create", "coupon", coupon.id, {"code": coupon.code}, request)
    db.commit()
    db.refresh(coupon)
    return coupon


@router.put("/coupons/{coupon_id}", response_model=CouponOut)
def admin_update_coupon(coupon_id: int, payload: CouponIn, request: Request, user: AdminUserDep, db: DbSession):
    coupon = db.get(Coupon, coupon_id)
    if coupon is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Coupon not found")
    if db.scalar(select(Coupon.id).where(Coupon.code == payload.code, Coupon.id != coupon_id)) is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "A coupon with this code already exists")
    _apply_coupon(coupon, payload)
    audit.record(db, user, "coupon.update", "coupon", coupon.id, {"code": coupon.code}, request)
    db.commit()
    db.refresh(coupon)
    return coupon


@router.delete("/coupons/{coupon_id}", response_model=Message, summary="Deactivate a coupon")
def admin_delete_coupon(coupon_id: int, request: Request, user: AdminUserDep, db: DbSession):
    coupon = db.get(Coupon, coupon_id)
    if coupon is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Coupon not found")
    coupon.is_active = False
    audit.record(db, user, "coupon.deactivate", "coupon", coupon.id, {"code": coupon.code}, request)
    db.commit()
    return Message(message="Coupon deactivated")


# ------------------------------------------------------------------ banners
@router.get("/banners", response_model=list[BannerOut])
def admin_list_banners(user: AdminUserDep, db: DbSession):
    return db.scalars(select(Banner).order_by(Banner.sort_order, Banner.id)).all()


@router.post("/banners", response_model=BannerOut, status_code=status.HTTP_201_CREATED)
def admin_create_banner(payload: BannerIn, request: Request, user: AdminUserDep, db: DbSession):
    banner = Banner(**payload.model_dump())
    db.add(banner)
    db.flush()
    audit.record(db, user, "banner.create", "banner", banner.id, {"title": banner.title}, request)
    db.commit()
    db.refresh(banner)
    return banner


@router.put("/banners/{banner_id}", response_model=BannerOut)
def admin_update_banner(banner_id: int, payload: BannerIn, request: Request, user: AdminUserDep, db: DbSession):
    banner = db.get(Banner, banner_id)
    if banner is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Banner not found")
    for key, value in payload.model_dump().items():
        setattr(banner, key, value)
    audit.record(db, user, "banner.update", "banner", banner.id, {"title": banner.title}, request)
    db.commit()
    db.refresh(banner)
    return banner


@router.delete("/banners/{banner_id}", response_model=Message)
def admin_delete_banner(banner_id: int, request: Request, user: AdminUserDep, db: DbSession):
    banner = db.get(Banner, banner_id)
    if banner is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Banner not found")
    audit.record(db, user, "banner.delete", "banner", banner.id, {"title": banner.title}, request)
    db.delete(banner)
    db.commit()
    return Message(message="Banner deleted")


# ------------------------------------------------------------------ offers broadcast (consent-only)
class OfferBroadcastIn(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    body: str = Field(min_length=3, max_length=1000)


@router.post("/offers/broadcast", response_model=Message,
             summary="Notify customers about an offer — only those who opted in to marketing")
def admin_broadcast_offer(payload: OfferBroadcastIn, request: Request, user: AdminUserDep, db: DbSession):
    count = notifications.notify_marketing(db, payload.title, payload.body)
    audit.record(db, user, "offer.broadcast", "notification", None, {"title": payload.title, "recipients": count}, request)
    db.commit()
    return Message(message=f"Offer sent to {count} customer(s) who opted in")


# ------------------------------------------------------------------ reviews moderation
class ReviewModerateIn(BaseModel):
    is_approved: bool


@router.get("/reviews", response_model=Page[ReviewOut])
def admin_list_reviews(user: StaffUser, db: DbSession, page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100)):
    total = db.scalar(select(func.count(Review.id))) or 0
    items = db.scalars(select(Review).order_by(Review.id.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    return Page[ReviewOut](items=[ReviewOut.model_validate(r) for r in items], total=total, page=page, page_size=page_size)


@router.put("/reviews/{review_id}", response_model=ReviewOut)
def admin_moderate_review(review_id: int, payload: ReviewModerateIn, request: Request, user: StaffUser, db: DbSession):
    review = db.get(Review, review_id)
    if review is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Review not found")
    review.is_approved = payload.is_approved
    audit.record(db, user, "review.moderate", "review", review.id, {"is_approved": payload.is_approved}, request)
    db.commit()
    return review
