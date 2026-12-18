from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from app.core.deps import CurrentUser, DbSession
from app.models.commerce import CartItem, Combo
from app.models.product import ProductVariant
from app.schemas.commerce import (
    CartItemIn,
    CartItemUpdateIn,
    CartMergeIn,
    CartOut,
    ComboOut,
    CouponApplyIn,
    CouponValidateOut,
)
from app.services import cart as cart_service

router = APIRouter(prefix="/api", tags=["cart"])


def _respond(db, user) -> dict:
    cart = cart_service.get_cart(db, user)
    return cart_service.to_out(cart_service.compute(db, cart))


def _sellable_variant(db, variant_id: int, quantity: int, already: int = 0) -> ProductVariant:
    variant = db.get(ProductVariant, variant_id)
    if variant is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Product variant not found")
    product = variant.product
    if not product.purchasable or not variant.is_active:
        raise HTTPException(status.HTTP_409_CONFLICT, "This item is not available for purchase")
    if variant.stock <= 0:
        raise HTTPException(status.HTTP_409_CONFLICT, "This item is out of stock")
    if quantity + already > variant.stock:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Only {variant.stock} left in stock")
    return variant


@router.get("/cart", response_model=CartOut)
def get_cart(user: CurrentUser, db: DbSession):
    return _respond(db, user)


@router.post("/cart/items", response_model=CartOut, status_code=status.HTTP_201_CREATED)
def add_to_cart(payload: CartItemIn, user: CurrentUser, db: DbSession):
    cart = cart_service.get_cart(db, user, create=True)
    already = sum(i.quantity for i in cart.items if i.variant_id == payload.variant_id)
    variant = _sellable_variant(db, payload.variant_id, payload.quantity, already)
    cart_service.add_item(db, cart, variant, payload.quantity)
    db.commit()
    return _respond(db, user)


@router.post("/cart/merge", response_model=CartOut, summary="Merge a guest (browser) cart into the account cart")
def merge_cart(payload: CartMergeIn, user: CurrentUser, db: DbSession):
    cart = cart_service.get_cart(db, user, create=True)
    for entry in payload.items:
        variant = db.get(ProductVariant, entry.variant_id)
        if variant is None or not variant.is_active or not variant.product.purchasable or variant.stock <= 0:
            continue  # silently skip lines that can no longer be bought
        already = sum(i.quantity for i in cart.items if i.variant_id == variant.id)
        quantity = min(entry.quantity, max(0, variant.stock - already))
        if quantity > 0:
            cart_service.add_item(db, cart, variant, quantity)
    db.commit()
    return _respond(db, user)


@router.put("/cart/items/{item_id}", response_model=CartOut)
def update_cart_item(item_id: int, payload: CartItemUpdateIn, user: CurrentUser, db: DbSession):
    cart = cart_service.get_cart(db, user)
    item = next((i for i in (cart.items if cart else []) if i.id == item_id), None)
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cart item not found")
    others = sum(i.quantity for i in cart.items if i.variant_id == item.variant_id and i.id != item.id)
    _sellable_variant(db, item.variant_id, payload.quantity, others)
    item.quantity = payload.quantity
    db.commit()
    return _respond(db, user)


@router.delete("/cart/items/{item_id}", response_model=CartOut)
def remove_cart_item(item_id: int, user: CurrentUser, db: DbSession):
    cart = cart_service.get_cart(db, user)
    item = next((i for i in (cart.items if cart else []) if i.id == item_id), None)
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cart item not found")
    cart.items.remove(item)
    db.commit()
    return _respond(db, user)


@router.delete("/cart", response_model=CartOut, summary="Empty the cart")
def clear_cart(user: CurrentUser, db: DbSession):
    cart = cart_service.get_cart(db, user)
    if cart:
        cart.items.clear()
        cart.coupon_code = None
        db.commit()
    return _respond(db, user)


@router.post("/cart/coupon", response_model=CartOut)
def apply_coupon(payload: CouponApplyIn, user: CurrentUser, db: DbSession):
    cart = cart_service.get_cart(db, user, create=True)
    comp = cart_service.compute(db, cart)
    result = cart_service.evaluate_coupon(db, payload.code, comp.subtotal - comp.combo_discount)
    if result is None or not result.valid:
        raise HTTPException(status.HTTP_409_CONFLICT, result.message if result else "Invalid coupon")
    cart.coupon_code = result.code
    db.commit()
    return _respond(db, user)


@router.delete("/cart/coupon", response_model=CartOut)
def remove_coupon(user: CurrentUser, db: DbSession):
    cart = cart_service.get_cart(db, user)
    if cart:
        cart.coupon_code = None
        db.commit()
    return _respond(db, user)


@router.post("/coupons/validate", response_model=CouponValidateOut, tags=["coupons"])
def validate_coupon(payload: CouponApplyIn, user: CurrentUser, db: DbSession):
    """Check a coupon against the current cart without applying it."""
    comp = cart_service.compute(db, cart_service.get_cart(db, user))
    result = cart_service.evaluate_coupon(db, payload.code, comp.subtotal - comp.combo_discount)
    return CouponValidateOut(
        code=result.code, valid=result.valid, discount=float(result.discount), message=result.message
    )


# ---------------------------------------------------------------- combos
def _live_combos(db):
    combos = db.scalars(select(Combo).where(Combo.is_active.is_(True)).order_by(Combo.id.desc())).unique().all()
    combos = [c for c in combos if c.is_live and c.items]
    cart_service.preload_products(db, {ci.variant.product_id for c in combos for ci in c.items})
    return combos


@router.get("/combos", response_model=list[ComboOut], tags=["combos"])
def list_combos(db: DbSession):
    return [cart_service.combo_out(c) for c in _live_combos(db)]


@router.get("/combos/{key}", response_model=ComboOut, tags=["combos"])
def get_combo(key: str, db: DbSession):
    for combo in _live_combos(db):
        if str(combo.id) == key or combo.slug == key.lower():
            return cart_service.combo_out(combo)
    raise HTTPException(status.HTTP_404_NOT_FOUND, "Combo not found")


@router.post("/cart/combos/{combo_id}", response_model=CartOut, status_code=status.HTTP_201_CREATED, tags=["combos"])
def add_combo_to_cart(combo_id: int, user: CurrentUser, db: DbSession):
    combo = db.get(Combo, combo_id)
    if combo is None or not combo.is_live or not combo.items:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Combo not found")
    cart = cart_service.get_cart(db, user, create=True)
    cart_service.preload_products(db, {ci.variant.product_id for ci in combo.items})
    for ci in combo.items:
        already = sum(i.quantity for i in cart.items if i.variant_id == ci.variant_id)
        _sellable_variant(db, ci.variant_id, ci.quantity, already)
    for ci in combo.items:
        cart_service.add_item(db, cart, ci.variant, ci.quantity, combo_id=combo.id)
    db.commit()
    return _respond(db, user)


__all__ = ["router", "CartItem"]
