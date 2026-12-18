from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Query
from sqlalchemy import Date, cast, func, literal_column, select
from sqlalchemy.orm import Session

from app.api.routes.store import has_demo_data
from app.core.deps import DbSession, StaffUser
from app.models.catalogue import GlobalDevice
from app.models.enums import (
    ORDER_OPEN_STATUSES,
    REPAIR_CLOSED_STATUSES,
    DeviceStatus,
    OrderStatus,
    PaymentStatus,
    ProductStatus,
    Role,
)
from app.models.misc import Enquiry
from app.models.order import Order, Payment, Refund
from app.models.product import Inventory, Product, ProductVariant
from app.models.repair import RepairRequest
from app.models.user import User
from app.schemas.commerce import OrderSummaryOut
from app.schemas.misc import DashboardOut, RevenuePoint, RevenueReportOut
from app.schemas.product import LowStockItem

router = APIRouter(prefix="/api/admin", tags=["admin: dashboard"])
IST = ZoneInfo("Asia/Kolkata")


def _today_start_utc() -> datetime:
    now_ist = datetime.now(IST)
    return datetime.combine(now_ist.date(), time.min, tzinfo=IST)


def revenue_series(db: Session, days: int) -> list[RevenuePoint]:
    """Paid amounts per IST calendar day (refunds are not netted off per day)."""
    start_date = datetime.now(IST).date() - timedelta(days=days - 1)
    start = datetime.combine(start_date, time.min, tzinfo=IST)
    # literal (not a bind parameter) so SELECT and GROUP BY are provably the same expression
    day = cast(func.timezone(literal_column("'Asia/Kolkata'"), Payment.paid_at), Date)
    rows = db.execute(
        select(day.label("day"), func.coalesce(func.sum(Payment.amount), 0), func.count(func.distinct(Payment.order_id)))
        .where(Payment.status.in_([PaymentStatus.paid.value, PaymentStatus.refunded.value]), Payment.paid_at >= start)
        .group_by(day)
    ).all()
    by_day = {row[0]: (float(row[1]), int(row[2])) for row in rows}
    series = []
    for offset in range(days):
        d = start_date + timedelta(days=offset)
        revenue, orders = by_day.get(d, (0.0, 0))
        series.append(RevenuePoint(date=d.isoformat(), revenue=revenue, orders=orders))
    return series


def low_stock_items(db: Session, limit: int = 20) -> tuple[list[LowStockItem], int]:
    available = Inventory.quantity - Inventory.reserved
    base = (
        select(ProductVariant, Product, Inventory)
        .join(Product, Product.id == ProductVariant.product_id)
        .join(Inventory, Inventory.variant_id == ProductVariant.id)
        .where(
            ProductVariant.is_active.is_(True),
            Product.archived_at.is_(None),
            Product.status.in_([ProductStatus.available.value, ProductStatus.out_of_stock.value]),
            available <= Inventory.low_stock_threshold,
        )
    )
    total = db.scalar(select(func.count()).select_from(base.with_only_columns(ProductVariant.id).subquery())) or 0
    rows = db.execute(base.order_by(available.asc(), ProductVariant.id).limit(limit)).unique().all()
    items = [
        LowStockItem(
            variant_id=v.id, product_id=p.id, product_name=p.name, variant_label=v.label, sku=v.sku,
            stock=max(0, inv.quantity - inv.reserved), low_stock_threshold=inv.low_stock_threshold,
        )
        for v, p, inv in rows
    ]
    return items, total


@router.get("/dashboard", response_model=DashboardOut)
def dashboard(user: StaffUser, db: DbSession):
    today = _today_start_utc()
    paid = db.scalar(
        select(func.coalesce(func.sum(Payment.amount), 0)).where(
            Payment.status.in_([PaymentStatus.paid.value, PaymentStatus.refunded.value])
        )
    )
    refunded = db.scalar(select(func.coalesce(func.sum(Refund.amount), 0)).where(Refund.status != "failed"))
    paid_today = db.scalar(
        select(func.coalesce(func.sum(Payment.amount), 0)).where(
            Payment.status.in_([PaymentStatus.paid.value, PaymentStatus.refunded.value]), Payment.paid_at >= today
        )
    )
    status_counts = dict(db.execute(select(Order.status, func.count(Order.id)).group_by(Order.status)).all())
    orders_total = sum(status_counts.values())
    orders_today = db.scalar(select(func.count(Order.id)).where(Order.created_at >= today)) or 0
    low, low_count = low_stock_items(db, 10)
    recent = db.scalars(select(Order).order_by(Order.id.desc()).limit(8)).unique().all()
    return DashboardOut(
        sales_total=float(paid) - float(refunded),
        sales_today=float(paid_today),
        orders_total=orders_total,
        orders_today=orders_today,
        orders_pending=sum(status_counts.get(s, 0) for s in ORDER_OPEN_STATUSES),
        orders_completed=status_counts.get(OrderStatus.delivered.value, 0),
        orders_cancelled=status_counts.get(OrderStatus.cancelled.value, 0)
        + status_counts.get(OrderStatus.refunded.value, 0),
        customers_total=db.scalar(select(func.count(User.id)).where(User.role == Role.customer.value)) or 0,
        products_total=db.scalar(select(func.count(Product.id)).where(Product.archived_at.is_(None))) or 0,
        products_available=db.scalar(
            select(func.count(Product.id)).where(
                Product.archived_at.is_(None), Product.status == ProductStatus.available.value
            )
        ) or 0,
        low_stock_count=low_count,
        low_stock=low,
        repairs_total=db.scalar(select(func.count(RepairRequest.id))) or 0,
        repairs_open=db.scalar(
            select(func.count(RepairRequest.id)).where(RepairRequest.status.not_in(REPAIR_CLOSED_STATUSES))
        ) or 0,
        devices_awaiting_review=db.scalar(
            select(func.count(GlobalDevice.id)).where(
                GlobalDevice.status.in_([DeviceStatus.discovered.value, DeviceStatus.awaiting_verification.value])
            )
        ) or 0,
        enquiries_new=db.scalar(select(func.count(Enquiry.id)).where(Enquiry.status == "new")) or 0,
        recent_orders=[OrderSummaryOut.model_validate(o) for o in recent],
        revenue_series=revenue_series(db, 14),
        has_demo_data=has_demo_data(db),
    )


@router.get("/reports/revenue", response_model=RevenueReportOut)
def revenue_report(user: StaffUser, db: DbSession, days: int = Query(30, ge=1, le=365)):
    series = revenue_series(db, days)
    return RevenueReportOut(
        days=days,
        total_revenue=round(sum(p.revenue for p in series), 2),
        total_orders=sum(p.orders for p in series),
        series=series,
    )


@router.get("/inventory/low-stock", response_model=list[LowStockItem])
def low_stock(user: StaffUser, db: DbSession, limit: int = Query(50, ge=1, le=200)):
    return low_stock_items(db, limit)[0]
