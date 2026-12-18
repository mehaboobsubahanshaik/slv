from decimal import Decimal

from fastapi import APIRouter, HTTPException, Query, Request, status
from sqlalchemy import func, or_, select

from app.api.routes.orders import find_order
from app.core.deps import DbSession, StaffUser
from app.core.utils import money
from app.models.enums import (
    DeliveryStatus,
    Fulfilment,
    OrderStatus,
    PaymentMethod,
    PaymentStatus,
)
from app.models.order import Delivery, Order, Refund
from app.models.user import User
from app.schemas.commerce import (
    DeliveryAssignIn,
    OrderOut,
    OrderStatusIn,
    OrderSummaryOut,
    RefundIn,
)
from app.schemas.common import Page
from app.services import audit, notifications
from app.services import orders as order_service
from app.services import payments as gateway

router = APIRouter(prefix="/api/admin/orders", tags=["admin: orders"])


def _order_or_404(db, key: str) -> Order:
    order = find_order(db, key)
    if order is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Order not found")
    return order


@router.get("", response_model=Page[OrderSummaryOut])
def admin_list_orders(
    user: StaffUser,
    db: DbSession,
    status_filter: str | None = Query(None, alias="status", description="Comma-separated statuses"),
    payment_status: str | None = None,
    fulfilment: str | None = None,
    q: str | None = Query(None, description="Order number, customer name or phone"),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
):
    stmt = select(Order)
    if status_filter:
        stmt = stmt.where(Order.status.in_([s.strip() for s in status_filter.split(",") if s.strip()]))
    if payment_status:
        stmt = stmt.where(Order.payment_status == payment_status)
    if fulfilment:
        stmt = stmt.where(Order.fulfilment == fulfilment)
    if q and q.strip():
        like = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(Order.order_number.ilike(like), Order.customer_name.ilike(like), Order.customer_phone.ilike(like))
        )
    total = db.scalar(select(func.count()).select_from(stmt.with_only_columns(Order.id).subquery())) or 0
    items = db.scalars(stmt.order_by(Order.id.desc()).offset((page - 1) * page_size).limit(page_size)).unique().all()
    return Page[OrderSummaryOut](
        items=[OrderSummaryOut.model_validate(o) for o in items], total=total, page=page, page_size=page_size
    )


@router.get("/{key}", response_model=OrderOut)
def admin_get_order(key: str, user: StaffUser, db: DbSession):
    return _order_or_404(db, key)


@router.put("/{key}/status", response_model=OrderOut)
def admin_set_order_status(key: str, payload: OrderStatusIn, request: Request, user: StaffUser, db: DbSession):
    order = _order_or_404(db, key)
    before = order.status
    audit.record(
        db, user, "order.status", "order", order.id,
        {"order_number": order.order_number, "from": before, "to": payload.status, "note": payload.note}, request,
    )
    return order_service.set_status(db, order, payload.status, payload.note, user)


@router.put("/{key}/delivery", response_model=OrderOut, summary="Assign a delivery person / update delivery progress")
def admin_assign_delivery(key: str, payload: DeliveryAssignIn, request: Request, user: StaffUser, db: DbSession):
    order = _order_or_404(db, key)
    if order.fulfilment != Fulfilment.delivery.value:
        raise HTTPException(status.HTTP_409_CONFLICT, "This is a store-pickup order")
    if order.status in (OrderStatus.cancelled.value, OrderStatus.refunded.value, OrderStatus.pending_payment.value):
        raise HTTPException(status.HTTP_409_CONFLICT, f"Order is {order.status.replace('_', ' ')}")
    if order.delivery is None:
        order.delivery = Delivery(status=DeliveryStatus.pending.value, charge=order.delivery_charge)
    delivery = order.delivery
    data = payload.model_dump(exclude_unset=True)
    if "assigned_to" in data:
        delivery.assigned_to = data["assigned_to"]
    if "assigned_phone" in data:
        delivery.assigned_phone = data["assigned_phone"]
    if data.get("tracking_note") is not None:
        delivery.tracking_note = data["tracking_note"]
    if data.get("status"):
        if data["status"] not in [s.value for s in DeliveryStatus]:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Invalid delivery status")
        delivery.status = data["status"]
    elif delivery.assigned_to and delivery.status == DeliveryStatus.pending.value:
        delivery.status = DeliveryStatus.assigned.value
    audit.record(db, user, "order.delivery", "order", order.id, {"order_number": order.order_number, **data}, request)
    if delivery.assigned_to:
        notifications.notify_user(
            db, db.get(User, order.user_id), "delivery_assigned", f"Delivery assigned for {order.order_number}",
            f"{delivery.assigned_to} will deliver your order."
            + (f" Contact: {delivery.assigned_phone}." if delivery.assigned_phone else ""),
            {"order_number": order.order_number}, email=False,
        )
    db.commit()
    return order


@router.post("/{key}/confirm-payment", response_model=OrderOut,
             summary="Record that a pay-at-store / on-delivery order has been paid")
def admin_confirm_cod_payment(key: str, request: Request, user: StaffUser, db: DbSession):
    order = _order_or_404(db, key)
    if order.payment_method != PaymentMethod.cod.value:
        raise HTTPException(status.HTTP_409_CONFLICT, "Online payments are confirmed by the payment gateway only")
    if order.status == OrderStatus.cancelled.value:
        raise HTTPException(status.HTTP_409_CONFLICT, "Order is cancelled")
    payment = next((p for p in order.payments if p.method == PaymentMethod.cod.value), None)
    if payment is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "No pay-at-store payment record for this order")
    if payment.status == PaymentStatus.paid.value:
        return order
    audit.record(db, user, "order.payment.confirm", "order", order.id,
                 {"order_number": order.order_number, "amount": float(payment.amount)}, request)
    return order_service.mark_payment_paid(db, payment, None, confirmed_by=user.id)


@router.post("/{key}/refund", response_model=OrderOut,
             summary="Refund a paid order (through the gateway for online payments; recorded for cash)")
def admin_refund_order(key: str, payload: RefundIn, request: Request, user: StaffUser, db: DbSession):
    order = _order_or_404(db, key)
    payment = next((p for p in order.payments if p.status == PaymentStatus.paid.value), None)
    if payment is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "This order has no completed payment to refund")
    already = sum((r.amount for r in order.refunds if r.status != "failed"), Decimal("0"))
    remaining = payment.amount - already
    amount = money(payload.amount) if payload.amount is not None else remaining
    if amount <= 0 or amount > remaining:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Refundable amount is ₹{remaining:.2f}")

    refund = Refund(order_id=order.id, payment_id=payment.id, amount=amount, reason=payload.reason, created_by=user.id)
    if payment.method == PaymentMethod.online.value:
        if not payment.gateway_payment_id:
            raise HTTPException(status.HTTP_409_CONFLICT, "Payment has no gateway reference to refund against")
        data = gateway.create_refund(  # 503 when the gateway is not configured, 502 if it rejects
            payment.gateway_payment_id, amount, {"order_number": order.order_number}
        )
        refund.gateway_refund_id = data.get("id")
        refund.status = "processed" if data.get("status") == "processed" else "initiated"
    else:
        refund.status = "recorded"  # cash handed back at the shop
    order.refunds.append(refund)

    if amount == remaining:
        payment.status = PaymentStatus.refunded.value
        order.payment_status = PaymentStatus.refunded.value
        if order.status != OrderStatus.cancelled.value:
            order.status = OrderStatus.refunded.value
    if payload.restore_stock:
        order_service.restore_stock(db, order)
    audit.record(db, user, "order.refund", "order", order.id,
                 {"order_number": order.order_number, "amount": float(amount), "reason": payload.reason}, request)
    notifications.notify_user(
        db, db.get(User, order.user_id), "refund", f"Refund for order {order.order_number}",
        f"A refund of ₹{amount:.2f} has been {'initiated' if refund.status != 'recorded' else 'recorded'}.",
        {"order_number": order.order_number},
    )
    db.commit()
    return order
