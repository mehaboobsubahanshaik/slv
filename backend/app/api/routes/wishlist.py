from fastapi import APIRouter, status
from pydantic import BaseModel
from sqlalchemy import select

from app.api.routes.products import get_product_or_404
from app.core.deps import CurrentUser, DbSession
from app.models.commerce import Wishlist, WishlistItem
from app.models.enums import PUBLIC_PRODUCT_STATUSES
from app.schemas.product import ProductListItem
from app.services.cart import preload_products

router = APIRouter(prefix="/api/wishlist", tags=["wishlist"])


class WishlistIn(BaseModel):
    product_id: int


class WishlistOut(BaseModel):
    items: list[ProductListItem]
    product_ids: list[int]


def _wishlist(db, user, create: bool = False) -> Wishlist | None:
    wl = db.scalars(select(Wishlist).where(Wishlist.user_id == user.id)).first()
    if wl is None and create:
        wl = Wishlist(user_id=user.id)
        db.add(wl)
        db.flush()
    return wl


def _respond(db, user) -> WishlistOut:
    wl = _wishlist(db, user)
    if wl is None:
        return WishlistOut(items=[], product_ids=[])
    preload_products(db, {i.product_id for i in wl.items})
    products = [
        i.product for i in wl.items
        if i.product.status in PUBLIC_PRODUCT_STATUSES and i.product.archived_at is None
    ]
    return WishlistOut(
        items=[ProductListItem.model_validate(p) for p in products], product_ids=[p.id for p in products]
    )


@router.get("", response_model=WishlistOut)
def get_wishlist(user: CurrentUser, db: DbSession):
    return _respond(db, user)


@router.post("/items", response_model=WishlistOut, status_code=status.HTTP_201_CREATED)
def add_to_wishlist(payload: WishlistIn, user: CurrentUser, db: DbSession):
    product = get_product_or_404(db, str(payload.product_id))
    wl = _wishlist(db, user, create=True)
    if not any(i.product_id == product.id for i in wl.items):
        item = WishlistItem(wishlist_id=wl.id, product_id=product.id)
        item.product = product
        wl.items.append(item)
        db.commit()
    return _respond(db, user)


@router.delete("/items/{product_id}", response_model=WishlistOut)
def remove_from_wishlist(product_id: int, user: CurrentUser, db: DbSession):
    wl = _wishlist(db, user)
    if wl:
        for item in list(wl.items):
            if item.product_id == product_id:
                wl.items.remove(item)
        db.commit()
    return _respond(db, user)
