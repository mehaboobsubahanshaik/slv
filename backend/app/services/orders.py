"""Order lifecycle: creation with transactional stock control, payment state changes, cancellation."""
import logging
from datetime import timedelta
from decimal import Decimal

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.deps import require_phone
from app.core.utils import money, now_utc, public_number
from app.models.commerce import Coupon
from app.models.enums import (
    DeliveryStatus,
    Fulfilment,
    OrderStatus,
    PaymentMethod,
    PaymentStatus,
    ProductStatus,
)
from app.models.order import Delivery, Order, OrderItem, Payment
from app.models.product import Inventory, Product
from app.models.user import CustomerAddress, User
from app.services import cart as cart_service
from app.services import delivery as delivery_service
from app.services import notifications, payments, settings_store

log = logging.getLogger("slv.orders")
ZERO = Decimal("0.00")


def payment_methods(db: Session) -> dict[str, bool]:
    cod = bool(settings_store.get_setting(db, "payments").get("cod_enabled", True))
    return {"online": payments.is_configured(), "cod": cod}


def _get_address(db: Session, user: User, address_id: int | None) -> CustomerAddress:
    if address_id is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Choose a delivery address")
    address = db.get(CustomerAddress, address_id)
    if address is None or address.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Address not found")
    return address


def quote_for_address(db: Session, address: CustomerAddress) -> delivery_service.Quote:
    """Delivery quote for a saved address. The server-side geocode of the address is cached on the row
    (cleared whenever the address text changes), so later quotes skip the geocoding call."""
    quote = delivery_service.quote_delivery(db, address.as_text(), address.lat, address.lng)
    if (address.lat is None or address.lng is None) and quote.destination:
        address.lat, address.lng = quote.destination.get("lat"), quote.destination.get("lng")
        db.flush()
    return quote


_quote_for = quote_for_address


def preview(db: Session, user: User, fulfilment: str, address_id: int | None) -> dict:
    """Final price breakdown for the checkout page. Authoritative totals are recomputed on order creation."""
    cart = cart_service.get_cart(db, user)
    comp = cart_service.compute(db, cart)
    blockers: list[str] = []
    if not comp.lines:
        blockers.append("Your cart is empty")
    if comp.has_issues:
        blockers.append("Some items in your cart are unavailable — please review your cart")
    if not user.profile_complete:
        blockers.append("Add your mobile number to continue")

    quote = None
    charge = ZERO
    if fulfilment == Fulfilment.delivery.value:
        if address_id is None:
            blockers.append("Choose a delivery address")
        else:
            address = _get_address(db, user, address_id)
            quote = _quote_for(db, address)
            if quote.available and quote.charge is not None:
                charge = quote.charge
            else:
                blockers.append(quote.message)
    methods = payment_methods(db)
    if not any(methods.values()):
        blockers.append("No payment method is available right now — please contact the shop")
    total = money(comp.total_before_delivery + charge)
    return {
        "cart": cart_service.to_out(comp),
        "fulfilment": fulfilment,
        "delivery": quote.as_dict() if quote else None,
        "delivery_charge": float(charge),
        "total": float(total),
        "can_place": not blockers,
        "blockers": blockers,
        "payment_methods": methods,
    }


def _unique_order_number(db: Session) -> str:
    for _ in range(8):
        number = public_number("SLV")
        if db.scalar(select(Order.id).where(Order.order_number == number)) is None:
            return number
    raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, "Could not allocate an order number")


def create_order(
    db: Session,
    user: User,
    fulfilment: str,
    payment_method: str,
    address_id: int | None,
    notes: str | None,
    idempotency_key: str | None,
) -> tuple[Order, bool]:
    """Returns (order, created). Stock is checked and decremented under row locks in one transaction."""
    phone = require_phone(user)

    if idempotency_key:
        existing = db.scalars(
            select(Order).where(Order.user_id == user.id, Order.idempotency_key == idempotency_key)
        ).unique().first()
        if existing:
            return existing, False

    methods = payment_methods(db)
    if payment_method == PaymentMethod.cod.value and not methods["cod"]:
        raise HTTPException(status.HTTP_409_CONFLICT, "Pay at store / on delivery is not available right now")
    if payment_method == PaymentMethod.online.value:
        payments.require_configured()

    cart = cart_service.get_cart(db, user)
    if cart is None or not cart.items:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Your cart is empty")

    address = None
    quote = None
    delivery_charge = ZERO
    if fulfilment == Fulfilment.delivery.value:
        address = _get_address(db, user, address_id)
        quote = _quote_for(db, address)
        if not quote.available or quote.charge is None:
            raise HTTPException(status.HTTP_409_CONFLICT, quote.message)
        delivery_charge = quote.charge

    # ---- critical section: lock inventory rows (stable order avoids deadlocks) ----
    variant_ids = sorted({i.variant_id for i in cart.items})
    inventory_rows = db.scalars(
        select(Inventory)
        .where(Inventory.variant_id.in_(variant_ids))
        .order_by(Inventory.variant_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    ).all()
    inventory = {row.variant_id: row for row in inventory_rows}

    comp = cart_service.compute(db, cart, lock_coupon=True)
    needed: dict[int, int] = {}
    for line in comp.lines:
        needed[line.variant.id] = needed.get(line.variant.id, 0) + line.quantity
    problems = []
    for line in comp.lines:
        row = inventory.get(line.variant.id)
        in_stock = (row.quantity - row.reserved) if row else 0
        if line.product.status == ProductStatus.out_of_stock.value and line.variant.is_active:
            problems.append(f"{line.product.name} is out of stock")
        elif not line.product.purchasable or not line.variant.is_active:
            problems.append(f"{line.product.name} is no longer available")
        elif needed[line.variant.id] > in_stock:
            problems.append(
                f"{line.product.name} ({line.variant.label}): only {max(in_stock, 0)} left in stock"
                if in_stock > 0
                else f"{line.product.name} ({line.variant.label}) is out of stock"
            )
    if problems:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "; ".join(dict.fromkeys(problems)))
    if comp.coupon and not comp.coupon.valid:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, comp.coupon.message)

    for variant_id, qty in needed.items():
        inventory[variant_id].quantity -= qty

    total = money(comp.total_before_delivery + delivery_charge)
    is_cod = payment_method == PaymentMethod.cod.value
    now = now_utc()
    order = Order(
        order_number=_unique_order_number(db),
        user_id=user.id,
        status=OrderStatus.placed.value if is_cod else OrderStatus.pending_payment.value,
        payment_status=PaymentStatus.pending.value,
        payment_method=payment_method,
        fulfilment=fulfilment,
        subtotal=comp.subtotal,
        combo_discount=comp.combo_discount,
        coupon_code=comp.coupon.code if comp.coupon and comp.coupon.valid else None,
        coupon_discount=comp.coupon_discount,
        delivery_charge=delivery_charge,
        delivery_distance_km=quote.distance_km if quote else None,
        total=total,
        customer_name=(address.recipient_name if address else user.name) or user.email,
        customer_phone=phone,
        customer_email=user.email,
        address=address.snapshot() if address else None,
        notes=notes,
        idempotency_key=idempotency_key,
        placed_at=now if is_cod else None,
    )
    touched_products: dict[int, Product] = {}
    for line in comp.lines:
        order.items.append(
            OrderItem(
                product_id=line.product.id,
                variant_id=line.variant.id,
                combo_id=line.item.combo_id,
                product_name=line.product.name,
                product_slug=line.product.slug,
                variant_label=line.variant.label,
                sku=line.variant.sku,
                image_url=line.product.image_url,
                unit_price=line.unit_price,
                mrp=line.mrp,
                quantity=line.quantity,
                line_total=line.line_total,
            )
        )
        line.product.units_sold += line.quantity
        touched_products[line.product.id] = line.product
    order.payments.append(
        Payment(
            method=payment_method,
            gateway=None if is_cod else "razorpay",
            status=PaymentStatus.pending.value,
            amount=total,
        )
    )
    if fulfilment == Fulfilment.delivery.value and quote is not None:
        order.delivery = Delivery(
            status=DeliveryStatus.pending.value,
            provider=quote.provider,
            distance_km=quote.distance_km,
            duration_min=quote.duration_min,
            charge=delivery_charge,
        )
    if comp.coupon and comp.coupon.valid and comp.coupon.coupon is not None:
        comp.coupon.coupon.used_count += 1

    db.add(order)
    for item in list(cart.items):
        db.delete(item)
    cart.items.clear()
    cart.coupon_code = None
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        if idempotency_key:
            existing = db.scalars(
                select(Order).where(Order.user_id == user.id, Order.idempotency_key == idempotency_key)
            ).unique().first()
            if existing:
                return existing, False
        raise HTTPException(status.HTTP_409_CONFLICT, "Order could not be created, please try again")

    for product in touched_products.values():
        product.sync_stock_status()

    if is_cod:
        notifications.notify_user(
            db, user, "order_placed", f"Order {order.order_number} placed",
            f"We have received your order of ₹{total:.2f}. Payment: pay at store / on delivery.",
            {"order_number": order.order_number},
        )
        notifications.notify_admins(
            db, "order_new", f"New order {order.order_number}",
            f"₹{total:.2f} · {order.item_count} item(s) · {fulfilment.replace('_', ' ')} · COD",
            {"order_id": order.id, "order_number": order.order_number},
        )
    db.commit()
    return order, True


def _lock_order(db: Session, order_id: int) -> Order:
    order = db.scalars(
        select(Order).where(Order.id == order_id).with_for_update(of=Order).execution_options(populate_existing=True)
    ).unique().one()
    return order


def restore_stock(db: Session, order: Order) -> None:
    if order.stock_restored:
        return
    quantities: dict[int, int] = {}
    for item in order.items:
        if item.variant_id:
            quantities[item.variant_id] = quantities.get(item.variant_id, 0) + item.quantity
    if quantities:
        rows = db.scalars(
            select(Inventory)
            .where(Inventory.variant_id.in_(sorted(quantities)))
            .order_by(Inventory.variant_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        ).all()
        for row in rows:
            row.quantity += quantities[row.variant_id]
        product_ids = {i.product_id for i in order.items if i.product_id}
        products = db.scalars(select(Product).where(Product.id.in_(product_ids))).unique().all() if product_ids else []
        sold = {}
        for item in order.items:
            if item.product_id:
                sold[item.product_id] = sold.get(item.product_id, 0) + item.quantity
        # Variants reference the same (now updated) Inventory objects through the identity map.
        for product in products:
            product.units_sold = max(0, product.units_sold - sold.get(product.id, 0))
            product.sync_stock_status()
    if order.coupon_code:
        coupon = db.scalars(select(Coupon).where(Coupon.code == order.coupon_code).with_for_update()).first()
        if coupon and coupon.used_count > 0:
            coupon.used_count -= 1
    order.stock_restored = True


def cancel_order(db: Session, order: Order, reason: str | None, actor: User | None, by_staff: bool = False) -> Order:
    order = _lock_order(db, order.id)
    if order.status == OrderStatus.cancelled.value:
        return order
    if order.status in (OrderStatus.delivered.value, OrderStatus.refunded.value):
        raise HTTPException(status.HTTP_409_CONFLICT, "This order can no longer be cancelled")
    if not by_staff and not order.can_cancel:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "This order is already being processed. Please contact the shop to cancel it.",
        )
    restore_stock(db, order)
    order.status = OrderStatus.cancelled.value
    order.cancelled_at = now_utc()
    order.cancel_reason = reason
    paid_online = False
    for payment in order.payments:
        if payment.status in (PaymentStatus.pending.value, PaymentStatus.failed.value):
            payment.status = PaymentStatus.cancelled.value
            payment.failure_reason = payment.failure_reason or "Order cancelled"
        elif payment.status == PaymentStatus.paid.value and payment.method == PaymentMethod.online.value:
            paid_online = True
    if order.payment_status in (PaymentStatus.pending.value, PaymentStatus.failed.value):
        order.payment_status = PaymentStatus.cancelled.value  # nothing was collected
    if order.delivery and order.delivery.status != DeliveryStatus.delivered.value:
        order.delivery.status = DeliveryStatus.cancelled.value
    customer = db.get(User, order.user_id)
    notifications.notify_user(
        db, customer, "order_cancelled", f"Order {order.order_number} cancelled",
        "Your order has been cancelled."
        + (" Your payment will be refunded by the shop." if paid_online else ""),
        {"order_number": order.order_number},
    )
    notifications.notify_admins(
        db, "order_cancelled", f"Order {order.order_number} cancelled",
        ("Refund required — the order was paid online. " if paid_online else "") + (reason or ""),
        {"order_id": order.id, "order_number": order.order_number, "refund_required": paid_online},
    )
    db.commit()
    return order


def mark_payment_paid(
    db: Session,
    payment: Payment,
    gateway_payment_id: str | None,
    signature: str | None = None,
    gateway_method: str | None = None,
    event_id: str | None = None,
    confirmed_by: int | None = None,
) -> Order:
    """Idempotent: replays (webhook retries, verify + webhook races) change nothing."""
    order = _lock_order(db, payment.order_id)
    payment = next(p for p in order.payments if p.id == payment.id)
    if event_id and event_id in (payment.processed_events or []):
        return order
    if event_id:
        payment.processed_events = [*(payment.processed_events or []), event_id]
    if payment.status == PaymentStatus.paid.value:
        db.commit()
        return order

    payment.status = PaymentStatus.paid.value
    payment.paid_at = now_utc()
    payment.gateway_payment_id = gateway_payment_id or payment.gateway_payment_id
    payment.gateway_signature = signature or payment.gateway_signature
    payment.gateway_method = gateway_method or payment.gateway_method
    payment.failure_reason = None
    payment.confirmed_by = confirmed_by
    order.payment_status = PaymentStatus.paid.value
    customer = db.get(User, order.user_id)

    if order.status == OrderStatus.cancelled.value:
        # Money arrived for an order that already expired / was cancelled: never silently keep it.
        notifications.notify_admins(
            db, "refund_required", f"Payment received for cancelled order {order.order_number}",
            f"₹{payment.amount:.2f} was paid after the order was cancelled. Please refund the customer.",
            {"order_id": order.id, "order_number": order.order_number, "refund_required": True},
        )
    else:
        if order.status == OrderStatus.pending_payment.value:
            order.status = OrderStatus.placed.value
            order.placed_at = now_utc()
            notifications.notify_admins(
                db, "order_new", f"New paid order {order.order_number}",
                f"₹{order.total:.2f} · {order.item_count} item(s) · {order.fulfilment.replace('_', ' ')}",
                {"order_id": order.id, "order_number": order.order_number},
            )
        notifications.notify_user(
            db, customer, "payment_success", f"Payment received for {order.order_number}",
            f"We have received your payment of ₹{payment.amount:.2f}. Thank you!",
            {"order_number": order.order_number},
        )
    db.commit()
    return order


def mark_payment_failed(db: Session, payment: Payment, reason: str | None, event_id: str | None = None) -> Order:
    order = _lock_order(db, payment.order_id)
    payment = next(p for p in order.payments if p.id == payment.id)
    if event_id and event_id in (payment.processed_events or []):
        return order
    if event_id:
        payment.processed_events = [*(payment.processed_events or []), event_id]
    if payment.status == PaymentStatus.pending.value:
        payment.status = PaymentStatus.failed.value
        payment.failure_reason = reason or "Payment failed"
        if order.payment_status == PaymentStatus.pending.value:
            order.payment_status = PaymentStatus.failed.value
        customer = db.get(User, order.user_id)
        notifications.notify_user(
            db, customer, "payment_failed", f"Payment failed for {order.order_number}",
            "Your payment did not go through. You can retry the payment from your orders page.",
            {"order_number": order.order_number},
        )
    db.commit()
    return order


def expire_pending_orders(db: Session) -> int:
    """Cancel unpaid online orders after the configured window and put their stock back."""
    cutoff = now_utc() - timedelta(minutes=settings.PENDING_PAYMENT_EXPIRY_MINUTES)
    stale = db.scalars(
        select(Order).where(Order.status == OrderStatus.pending_payment.value, Order.created_at < cutoff)
    ).unique().all()
    count = 0
    for order in stale:
        try:
            cancel_order(db, order, "Payment not completed in time", actor=None, by_staff=True)
            count += 1
        except Exception:
            db.rollback()
            log.exception("failed to expire order %s", order.order_number)
    return count


# Statuses staff may set directly, and what they imply for the delivery record.
STAFF_SETTABLE = (
    OrderStatus.placed.value,
    OrderStatus.confirmed.value,
    OrderStatus.packed.value,
    OrderStatus.dispatched.value,
    OrderStatus.out_for_delivery.value,
    OrderStatus.ready_for_pickup.value,
    OrderStatus.delivered.value,
    OrderStatus.cancelled.value,
)

STATUS_MESSAGES = {
    OrderStatus.confirmed.value: "Your order has been confirmed by the shop.",
    OrderStatus.packed.value: "Your order has been packed.",
    OrderStatus.dispatched.value: "Your order has been dispatched.",
    OrderStatus.out_for_delivery.value: "Your order is out for delivery.",
    OrderStatus.ready_for_pickup.value: "Your order is ready for pickup at the shop.",
    OrderStatus.delivered.value: "Your order has been delivered. Thank you for shopping with SLV!",
}


def set_status(db: Session, order: Order, new_status: str, note: str | None, actor: User) -> Order:
    if new_status not in STAFF_SETTABLE:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"Status must be one of: {', '.join(STAFF_SETTABLE)}")
    if new_status == OrderStatus.cancelled.value:
        return cancel_order(db, order, note or "Cancelled by the shop", actor, by_staff=True)
    order = _lock_order(db, order.id)
    if order.status in (OrderStatus.cancelled.value, OrderStatus.refunded.value):
        raise HTTPException(status.HTTP_409_CONFLICT, f"Order is {order.status} and cannot be updated")
    if order.status == OrderStatus.pending_payment.value and new_status != OrderStatus.placed.value:
        raise HTTPException(status.HTTP_409_CONFLICT, "Order is still awaiting payment")
    if new_status in (OrderStatus.dispatched.value, OrderStatus.out_for_delivery.value) and \
            order.fulfilment != Fulfilment.delivery.value:
        raise HTTPException(status.HTTP_409_CONFLICT, "This is a store-pickup order")
    if new_status == OrderStatus.ready_for_pickup.value and order.fulfilment != Fulfilment.store_pickup.value:
        raise HTTPException(status.HTTP_409_CONFLICT, "This is a home-delivery order")
    order.status = new_status
    now = now_utc()
    if order.placed_at is None:
        order.placed_at = now
    if order.delivery:
        if new_status == OrderStatus.dispatched.value:
            order.delivery.status = DeliveryStatus.dispatched.value
            order.delivery.dispatched_at = order.delivery.dispatched_at or now
        elif new_status == OrderStatus.out_for_delivery.value:
            order.delivery.status = DeliveryStatus.out_for_delivery.value
            order.delivery.dispatched_at = order.delivery.dispatched_at or now
        elif new_status == OrderStatus.delivered.value:
            order.delivery.status = DeliveryStatus.delivered.value
            order.delivery.delivered_at = now
        if note:
            order.delivery.tracking_note = note
    message = STATUS_MESSAGES.get(new_status)
    if message:
        customer = db.get(User, order.user_id)
        notifications.notify_user(
            db, customer, "order_status", f"Order {order.order_number}: {new_status.replace('_', ' ')}",
            message + (f" Note: {note}" if note else ""),
            {"order_number": order.order_number, "status": new_status},
        )
    db.commit()
    return order
