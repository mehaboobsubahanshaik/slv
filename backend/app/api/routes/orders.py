from fastapi import APIRouter, Header, HTTPException, Query, Request, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.deps import CurrentUser, DbSession, OptionalUser, limiter
from app.core.utils import normalise_phone
from app.models.order import Order
from app.models.user import User
from app.schemas.commerce import (
    DeliveryCalcIn,
    DeliveryQuoteOut,
    OrderCancelIn,
    OrderCreateIn,
    OrderOut,
    OrderPreviewIn,
    OrderPreviewOut,
    OrderSummaryOut,
    OrderTrackOut,
)
from app.schemas.common import Page, TrackIn
from app.services import delivery as delivery_service
from app.services import orders as order_service

router = APIRouter(prefix="/api", tags=["orders"])


def find_order(db: Session, key: str) -> Order | None:
    stmt = select(Order)
    stmt = stmt.where(Order.id == int(key)) if key.isdigit() else stmt.where(Order.order_number == key.upper())
    return db.scalars(stmt).unique().first()


def own_order_or_404(db: Session, user: User, key: str) -> Order:
    order = find_order(db, key)
    if order is None or (order.user_id != user.id and not user.is_staff):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Order not found")
    return order


@router.post("/delivery/calculate", response_model=DeliveryQuoteOut, tags=["delivery"],
             summary="Road distance + delivery charge from the shop to an address")
def calculate_delivery(payload: DeliveryCalcIn, user: CurrentUser, db: DbSession):
    """The charge is always derived server-side from the admin-configured slabs."""
    lat, lng = payload.lat, payload.lng
    if payload.address_id is not None:
        from app.models.user import CustomerAddress

        address = db.get(CustomerAddress, payload.address_id)
        if address is None or address.user_id != user.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Address not found")
        quote = order_service.quote_for_address(db, address)
        db.commit()  # keeps the cached geocode of the address
        return quote.as_dict()
    else:
        parts = [payload.line1, payload.line2, payload.landmark, payload.city, payload.state, payload.pincode]
        text = ", ".join(p for p in parts if p)
        if text:
            text += ", India"
        if not text and (lat is None or lng is None):
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Provide an address or coordinates")
    return delivery_service.quote_delivery(db, text or None, lat, lng).as_dict()


@router.post("/orders/preview", response_model=OrderPreviewOut, summary="Checkout price breakdown")
def preview_order(payload: OrderPreviewIn, user: CurrentUser, db: DbSession):
    result = order_service.preview(db, user, payload.fulfilment, payload.address_id)
    db.commit()  # keeps the cached geocode of the address (nothing else is written here)
    return result


@router.post("/orders", response_model=OrderOut, status_code=status.HTTP_201_CREATED,
             summary="Create an order from the cart (totals and stock are verified server-side)")
def create_order(
    payload: OrderCreateIn,
    response: Response,
    user: CurrentUser,
    db: DbSession,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key", max_length=80),
):
    order, created = order_service.create_order(
        db,
        user,
        fulfilment=payload.fulfilment,
        payment_method=payload.payment_method,
        address_id=payload.address_id,
        notes=payload.notes,
        idempotency_key=payload.idempotency_key or idempotency_key,
    )
    if not created:
        response.status_code = status.HTTP_200_OK
    return order


@router.get("/orders", response_model=Page[OrderSummaryOut])
def list_orders(user: CurrentUser, db: DbSession, page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=50)):
    total = db.scalar(select(func.count(Order.id)).where(Order.user_id == user.id)) or 0
    items = db.scalars(
        select(Order).where(Order.user_id == user.id).order_by(Order.id.desc())
        .offset((page - 1) * page_size).limit(page_size)
    ).unique().all()
    return Page[OrderSummaryOut](
        items=[OrderSummaryOut.model_validate(o) for o in items], total=total, page=page, page_size=page_size
    )


@router.post("/orders/track", response_model=OrderTrackOut,
             summary="Track an order by number (owner, or anyone who knows the order's phone number)")
@limiter.limit("20/minute")
def track_order(request: Request, payload: TrackIn, db: DbSession, user: OptionalUser):
    order_number, phone = payload.reference.strip(), payload.phone
    order = find_order(db, order_number) if order_number else None
    authorised = False
    if order is not None:
        if user is not None and (order.user_id == user.id or user.is_staff):
            authorised = True
        elif phone:
            try:
                authorised = normalise_phone(phone) == order.customer_phone
            except ValueError:
                authorised = False
    if order is None or not authorised:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Order not found. Check the order number and mobile number.")
    return OrderTrackOut(
        order_number=order.order_number,
        status=order.status,
        payment_status=order.payment_status,
        payment_method=order.payment_method,
        fulfilment=order.fulfilment,
        item_count=order.item_count,
        total=float(order.total),
        delivery_status=order.delivery.status if order.delivery else None,
        dispatched_at=order.delivery.dispatched_at if order.delivery else None,
        delivered_at=order.delivery.delivered_at if order.delivery else None,
        created_at=order.created_at,
    )


@router.get("/orders/{key}", response_model=OrderOut, summary="Order detail by id or order number")
def get_order(key: str, user: CurrentUser, db: DbSession):
    return own_order_or_404(db, user, key)


@router.post("/orders/{key}/cancel", response_model=OrderOut)
def cancel_order(key: str, payload: OrderCancelIn, user: CurrentUser, db: DbSession):
    order = own_order_or_404(db, user, key)
    if order.user_id != user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Use the admin panel to cancel customer orders")
    return order_service.cancel_order(db, order, payload.reason or "Cancelled by customer", user)
