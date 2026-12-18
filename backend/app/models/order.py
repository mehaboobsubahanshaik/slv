from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, Money, TimestampMixin, enum_check
from app.models.enums import (
    ORDER_CUSTOMER_CANCELLABLE,
    DeliveryStatus,
    Fulfilment,
    OrderStatus,
    PaymentMethod,
    PaymentStatus,
)


class Order(Base, TimestampMixin):
    __tablename__ = "orders"
    __table_args__ = (
        enum_check("status", OrderStatus),
        enum_check("payment_status", PaymentStatus, "payment_status_valid"),
        enum_check("payment_method", PaymentMethod, "payment_method_valid"),
        enum_check("fulfilment", Fulfilment, "fulfilment_valid"),
        UniqueConstraint("user_id", "idempotency_key", name="uq_orders_user_idempotency"),
        CheckConstraint("total >= 0", name="total_non_negative"),
        Index("ix_orders_status_created", "status", "created_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    order_number: Mapped[str] = mapped_column(String(24), unique=True, nullable=False)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False)
    payment_status: Mapped[str] = mapped_column(String(16), default=PaymentStatus.pending.value, nullable=False)
    payment_method: Mapped[str] = mapped_column(String(10), nullable=False)
    fulfilment: Mapped[str] = mapped_column(String(16), nullable=False)

    subtotal: Mapped[Decimal] = mapped_column(Money, nullable=False)
    combo_discount: Mapped[Decimal] = mapped_column(Money, default=0, nullable=False)
    coupon_code: Mapped[str | None] = mapped_column(String(40))
    coupon_discount: Mapped[Decimal] = mapped_column(Money, default=0, nullable=False)
    delivery_charge: Mapped[Decimal] = mapped_column(Money, default=0, nullable=False)
    delivery_distance_km: Mapped[float | None] = mapped_column(Float)
    total: Mapped[Decimal] = mapped_column(Money, nullable=False)

    customer_name: Mapped[str] = mapped_column(String(200), nullable=False)
    customer_phone: Mapped[str] = mapped_column(String(15), nullable=False)
    customer_email: Mapped[str | None] = mapped_column(String(320))
    address: Mapped[dict | None] = mapped_column(JSONB)  # snapshot at order time
    notes: Mapped[str | None] = mapped_column(Text)

    idempotency_key: Mapped[str | None] = mapped_column(String(80))
    stock_restored: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    placed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    cancel_reason: Mapped[str | None] = mapped_column(Text)

    items: Mapped[list["OrderItem"]] = relationship(
        back_populates="order", cascade="all, delete-orphan", lazy="selectin", order_by="OrderItem.id"
    )
    payments: Mapped[list["Payment"]] = relationship(
        back_populates="order", cascade="all, delete-orphan", lazy="selectin", order_by="Payment.id"
    )
    refunds: Mapped[list["Refund"]] = relationship(
        back_populates="order", cascade="all, delete-orphan", lazy="selectin", order_by="Refund.id"
    )
    delivery: Mapped["Delivery | None"] = relationship(
        back_populates="order", uselist=False, cascade="all, delete-orphan", lazy="joined"
    )

    @property
    def can_cancel(self) -> bool:
        return self.status in ORDER_CUSTOMER_CANCELLABLE

    @property
    def item_count(self) -> int:
        return sum(i.quantity for i in self.items)

    @property
    def discount_total(self) -> Decimal:
        return (self.combo_discount or Decimal(0)) + (self.coupon_discount or Decimal(0))


class OrderItem(Base):
    __tablename__ = "order_items"
    __table_args__ = (CheckConstraint("quantity > 0", name="quantity_positive"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True)
    product_id: Mapped[int | None] = mapped_column(ForeignKey("products.id", ondelete="SET NULL"), index=True)
    variant_id: Mapped[int | None] = mapped_column(ForeignKey("product_variants.id", ondelete="SET NULL"))
    combo_id: Mapped[int | None] = mapped_column(ForeignKey("combos.id", ondelete="SET NULL"))
    product_name: Mapped[str] = mapped_column(String(250), nullable=False)
    product_slug: Mapped[str | None] = mapped_column(String(280))
    variant_label: Mapped[str | None] = mapped_column(String(120))
    sku: Mapped[str | None] = mapped_column(String(80))
    image_url: Mapped[str | None] = mapped_column(String(1000))
    unit_price: Mapped[Decimal] = mapped_column(Money, nullable=False)
    mrp: Mapped[Decimal] = mapped_column(Money, nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    line_total: Mapped[Decimal] = mapped_column(Money, nullable=False)

    order: Mapped[Order] = relationship(back_populates="items")


class Payment(Base, TimestampMixin):
    """Payment attempts are kept apart from orders; gateway identifiers are stored, never card/UPI data."""

    __tablename__ = "payments"
    __table_args__ = (enum_check("status", PaymentStatus),)

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True)
    method: Mapped[str] = mapped_column(String(20), nullable=False)   # online | cod
    gateway: Mapped[str | None] = mapped_column(String(30))           # razorpay
    status: Mapped[str] = mapped_column(String(16), default=PaymentStatus.pending.value, nullable=False)
    amount: Mapped[Decimal] = mapped_column(Money, nullable=False)
    currency: Mapped[str] = mapped_column(String(3), default="INR", nullable=False)
    gateway_order_id: Mapped[str | None] = mapped_column(String(80), unique=True)
    gateway_payment_id: Mapped[str | None] = mapped_column(String(80), unique=True)
    gateway_signature: Mapped[str | None] = mapped_column(String(200))
    gateway_method: Mapped[str | None] = mapped_column(String(40))    # upi / card / netbanking as reported
    failure_reason: Mapped[str | None] = mapped_column(Text)
    processed_events: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    confirmed_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))

    order: Mapped[Order] = relationship(back_populates="payments")


class Refund(Base, TimestampMixin):
    __tablename__ = "refunds"
    __table_args__ = (CheckConstraint("amount > 0", name="amount_positive"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True)
    payment_id: Mapped[int | None] = mapped_column(ForeignKey("payments.id", ondelete="SET NULL"))
    amount: Mapped[Decimal] = mapped_column(Money, nullable=False)
    reason: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default="recorded", nullable=False)  # recorded | processed | failed
    gateway_refund_id: Mapped[str | None] = mapped_column(String(80), unique=True)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))

    order: Mapped[Order] = relationship(back_populates="refunds")


class Delivery(Base, TimestampMixin):
    __tablename__ = "deliveries"
    __table_args__ = (enum_check("status", DeliveryStatus),)

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), unique=True, nullable=False)
    status: Mapped[str] = mapped_column(String(20), default=DeliveryStatus.pending.value, nullable=False)
    provider: Mapped[str | None] = mapped_column(String(30))       # distance provider used for the quote
    distance_km: Mapped[float | None] = mapped_column(Float)
    duration_min: Mapped[float | None] = mapped_column(Float)
    charge: Mapped[Decimal] = mapped_column(Money, default=0, nullable=False)
    assigned_to: Mapped[str | None] = mapped_column(String(120))
    assigned_phone: Mapped[str | None] = mapped_column(String(15))
    tracking_note: Mapped[str | None] = mapped_column(Text)
    dispatched_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    order: Mapped[Order] = relationship(back_populates="delivery")
