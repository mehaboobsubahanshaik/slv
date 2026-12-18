import json
import logging

from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy import select

from app.api.routes.orders import find_order
from app.core.config import settings
from app.core.deps import CurrentUser, DbSession, limiter
from app.models.enums import OrderStatus, PaymentMethod, PaymentStatus
from app.models.order import Order, Payment, Refund
from app.schemas.commerce import (
    OrderOut,
    PaymentCreateIn,
    PaymentCreateOut,
    PaymentOut,
    PaymentVerifyIn,
    PaymentVerifyOut,
)
from app.services import orders as order_service
from app.services import payments as gateway
from app.services import settings_store

log = logging.getLogger("slv.payments")
router = APIRouter(prefix="/api/payments", tags=["payments"])


@router.get("", response_model=list[PaymentOut], summary="My payments")
def my_payments(user: CurrentUser, db: DbSession):
    return db.scalars(
        select(Payment).join(Order, Order.id == Payment.order_id)
        .where(Order.user_id == user.id).order_by(Payment.id.desc()).limit(100)
    ).all()


@router.post("/create", response_model=PaymentCreateOut,
             summary="Create a gateway order for an unpaid online order (amount comes from the server-side order)")
def create_payment(payload: PaymentCreateIn, user: CurrentUser, db: DbSession):
    gateway.require_configured()  # 503 with a clear message when Razorpay keys are absent
    key = str(payload.order_id) if payload.order_id is not None else (payload.order_number or "")
    order = find_order(db, key) if key else None
    if order is None or order.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Order not found")
    if order.payment_method != PaymentMethod.online.value:
        raise HTTPException(status.HTTP_409_CONFLICT, "This order is not set for online payment")
    if order.payment_status == PaymentStatus.paid.value:
        raise HTTPException(status.HTTP_409_CONFLICT, "This order is already paid")
    if order.status != OrderStatus.pending_payment.value:
        raise HTTPException(status.HTTP_409_CONFLICT, f"This order is {order.status.replace('_', ' ')}")

    # Re-use the open gateway order when the customer retries, otherwise create one.
    payment = next(
        (p for p in order.payments
         if p.status == PaymentStatus.pending.value and p.method == PaymentMethod.online.value
         and p.amount == order.total),
        None,
    )
    if payment is None:
        payment = Payment(order_id=order.id, method=PaymentMethod.online.value, gateway="razorpay",
                          status=PaymentStatus.pending.value, amount=order.total)
        order.payments.append(payment)
        db.flush()
    if not payment.gateway_order_id:
        data = gateway.create_gateway_order(
            order.total, receipt=order.order_number, notes={"order_number": order.order_number}
        )
        payment.gateway_order_id = data["id"]
        payment.gateway = "razorpay"
    if order.payment_status == PaymentStatus.failed.value:
        order.payment_status = PaymentStatus.pending.value
    db.commit()

    info = settings_store.get_setting(db, "store_info")
    return PaymentCreateOut(
        gateway="razorpay",
        key_id=settings.RAZORPAY_KEY_ID,
        gateway_order_id=payment.gateway_order_id,
        amount=gateway.to_paise(order.total),
        currency="INR",
        order_number=order.order_number,
        name=info.get("brand_name") or "SLV",
        description=f"Order {order.order_number}",
        prefill={"name": order.customer_name, "email": order.customer_email, "contact": order.customer_phone},
    )


@router.post("/verify", response_model=PaymentVerifyOut,
             summary="Verify the checkout signature returned by the gateway")
def verify_payment(payload: PaymentVerifyIn, user: CurrentUser, db: DbSession):
    gateway.require_configured()
    payment = db.scalars(select(Payment).where(Payment.gateway_order_id == payload.razorpay_order_id)).first()
    if payment is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Payment not found")
    order = db.get(Order, payment.order_id)
    if order is None or order.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Payment not found")
    if not gateway.verify_checkout_signature(
        payload.razorpay_order_id, payload.razorpay_payment_id, payload.razorpay_signature
    ):
        log.warning("invalid checkout signature for order %s", order.order_number)
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Payment verification failed")

    # Signature proves the pair came from the gateway; also confirm amount/state server-to-server.
    method = None
    try:
        remote = gateway.fetch_payment(payload.razorpay_payment_id)
        method = remote.get("method")
        if remote.get("order_id") != payload.razorpay_order_id or int(remote.get("amount", 0)) != gateway.to_paise(payment.amount):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Payment details do not match the order")
        if remote.get("status") == "failed":
            order = order_service.mark_payment_failed(db, payment, remote.get("error_description"))
            return PaymentVerifyOut(status="failed", order=OrderOut.model_validate(order))
        if remote.get("status") not in ("captured", "authorized"):
            # e.g. still "created", or already refunded: do not treat it as money received
            raise HTTPException(status.HTTP_409_CONFLICT, "Payment is not complete yet. Please try again in a moment.")
    except HTTPException as exc:
        if exc.status_code != status.HTTP_502_BAD_GATEWAY:
            raise
        log.warning("could not re-fetch payment %s; relying on signature", payload.razorpay_payment_id)

    order = order_service.mark_payment_paid(
        db, payment, payload.razorpay_payment_id, payload.razorpay_signature, gateway_method=method
    )
    return PaymentVerifyOut(status="paid", order=OrderOut.model_validate(order))


@router.post("/webhook", summary="Razorpay webhook (signature-verified, idempotent)", include_in_schema=True)
@limiter.exempt
async def webhook(request: Request, db: DbSession):
    body = await request.body()
    signature = request.headers.get("x-razorpay-signature")
    if not settings.RAZORPAY_WEBHOOK_SECRET:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Webhook secret is not configured")
    if not gateway.verify_webhook_signature(body, signature):
        log.warning("rejected webhook with invalid signature")
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid webhook signature")
    try:
        event = json.loads(body)
    except ValueError:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid JSON")
    return process_webhook_event(db, event, request.headers.get("x-razorpay-event-id"))


def process_webhook_event(db, event: dict, event_id: str | None) -> dict:
    name = event.get("event", "")
    payload = event.get("payload") or {}
    pay_entity = ((payload.get("payment") or {}).get("entity")) or {}
    refund_entity = ((payload.get("refund") or {}).get("entity")) or {}
    order_entity = ((payload.get("order") or {}).get("entity")) or {}
    gateway_order_id = pay_entity.get("order_id") or order_entity.get("id")
    event_id = event_id or f"{name}:{pay_entity.get('id') or refund_entity.get('id') or gateway_order_id}"

    if name in ("payment.captured", "payment.authorized", "order.paid", "payment.failed"):
        payment = (
            db.scalars(select(Payment).where(Payment.gateway_order_id == gateway_order_id)).first()
            if gateway_order_id else None
        )
        if payment is None:
            return {"status": "ignored", "reason": "unknown order"}
        if name == "payment.failed":
            if payment.status == PaymentStatus.paid.value:
                return {"status": "ignored", "reason": "already paid"}
            order_service.mark_payment_failed(
                db, payment, (pay_entity.get("error_description") or "Payment failed"), event_id=event_id
            )
            return {"status": "ok", "result": "failed"}
        if name == "payment.authorized":
            return {"status": "ok", "result": "noted"}  # wait for capture
        amount = pay_entity.get("amount") or order_entity.get("amount_paid")
        if amount is not None and int(amount) != gateway.to_paise(payment.amount):
            log.error("webhook amount mismatch for gateway order %s", gateway_order_id)
            return {"status": "ignored", "reason": "amount mismatch"}
        order_service.mark_payment_paid(
            db, payment, pay_entity.get("id"), gateway_method=pay_entity.get("method"), event_id=event_id
        )
        return {"status": "ok", "result": "paid"}

    if name in ("refund.processed", "refund.failed"):
        refund = db.scalars(select(Refund).where(Refund.gateway_refund_id == refund_entity.get("id"))).first()
        if refund is not None:
            refund.status = "processed" if name == "refund.processed" else "failed"
            db.commit()
            return {"status": "ok", "result": refund.status}
        return {"status": "ignored", "reason": "unknown refund"}

    return {"status": "ignored", "reason": f"unhandled event {name}"}
