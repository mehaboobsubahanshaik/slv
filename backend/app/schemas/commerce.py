from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field, field_validator

from app.core.utils import normalise_phone, valid_pincode
from app.schemas.common import ORMModel


# ---------- Cart ----------
class CartItemIn(BaseModel):
    variant_id: int
    quantity: int = Field(default=1, ge=1, le=20)


class CartItemUpdateIn(BaseModel):
    quantity: int = Field(ge=1, le=20)


class CartMergeIn(BaseModel):
    items: list[CartItemIn] = Field(default=[], max_length=50)


class CouponApplyIn(BaseModel):
    code: str = Field(min_length=2, max_length=40)


class CartItemOut(BaseModel):
    id: int
    variant_id: int
    product_id: int
    product_slug: str
    product_name: str
    brand_name: str | None = None
    department: str
    variant_label: str
    sku: str
    image_url: str | None = None
    unit_price: float
    mrp: float
    quantity: int
    line_total: float
    stock: int
    available: bool
    combo_id: int | None = None
    is_demo: bool = False
    issue: str | None = None


class AppliedCoupon(BaseModel):
    code: str
    valid: bool
    discount: float
    message: str


class AppliedCombo(BaseModel):
    combo_id: int
    name: str
    sets: int
    discount: float


class CartOut(BaseModel):
    id: int | None = None
    items: list[CartItemOut] = []
    item_count: int = 0
    subtotal: float = 0
    mrp_total: float = 0
    savings: float = 0
    combo_discount: float = 0
    combos: list[AppliedCombo] = []
    coupon: AppliedCoupon | None = None
    coupon_discount: float = 0
    total_before_delivery: float = 0
    has_issues: bool = False


class CouponValidateOut(AppliedCoupon):
    pass


# ---------- Combos ----------
class ComboItemOut(BaseModel):
    variant_id: int
    product_id: int
    product_slug: str
    product_name: str
    variant_label: str
    image_url: str | None = None
    quantity: int
    unit_price: float
    in_stock: bool


class ComboOut(BaseModel):
    id: int
    name: str
    slug: str
    description: str | None = None
    discount_type: str
    discount_value: float
    items: list[ComboItemOut] = []
    original_total: float
    combo_price: float
    savings: float
    available: bool
    is_active: bool = True
    is_demo: bool = False
    starts_at: datetime | None = None
    ends_at: datetime | None = None


class ComboItemIn(BaseModel):
    variant_id: int
    quantity: int = Field(default=1, ge=1, le=10)


class ComboIn(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    slug: str | None = None
    description: str | None = None
    discount_type: str = Field(default="percent", pattern="^(percent|fixed)$")
    discount_value: float = Field(ge=0)
    is_active: bool = True
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    items: list[ComboItemIn] = Field(min_length=2, max_length=10)


# ---------- Coupons ----------
class CouponIn(BaseModel):
    code: str = Field(min_length=2, max_length=40)
    description: str | None = None
    discount_type: str = Field(pattern="^(percent|fixed)$")
    discount_value: float = Field(gt=0)
    min_order_amount: float = Field(default=0, ge=0)
    max_discount: float | None = Field(default=None, ge=0)
    usage_limit: int | None = Field(default=None, ge=1)
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    is_active: bool = True

    @field_validator("code")
    @classmethod
    def _upper(cls, v):
        return v.strip().upper()


class CouponOut(ORMModel):
    id: int
    code: str
    description: str | None = None
    discount_type: str
    discount_value: float
    min_order_amount: float
    max_discount: float | None = None
    usage_limit: int | None = None
    used_count: int
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    is_active: bool
    is_demo: bool = False


# ---------- Delivery ----------
class DeliveryCalcIn(BaseModel):
    address_id: int | None = None
    line1: str | None = Field(default=None, max_length=300)
    line2: str | None = Field(default=None, max_length=300)
    landmark: str | None = Field(default=None, max_length=200)
    city: str | None = Field(default=None, max_length=100)
    state: str | None = Field(default=None, max_length=100)
    pincode: str | None = None
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)

    @field_validator("pincode")
    @classmethod
    def _pin(cls, v):
        return valid_pincode(v) if v else None


class DeliverySlab(BaseModel):
    up_to_km: float = Field(gt=0)
    charge: float = Field(ge=0)


class DeliveryQuoteOut(BaseModel):
    available: bool
    provider: str
    distance_km: float | None = None
    duration_min: float | None = None
    charge: float | None = None
    requires_manual_approval: bool = False
    message: str
    origin_verified: bool = False
    destination: dict[str, float] | None = None


# ---------- Orders ----------
class OrderPreviewIn(BaseModel):
    fulfilment: str = Field(pattern="^(delivery|store_pickup)$")
    address_id: int | None = None


class OrderCreateIn(OrderPreviewIn):
    payment_method: str = Field(pattern="^(online|cod)$")
    notes: str | None = Field(default=None, max_length=1000)
    idempotency_key: str | None = Field(default=None, min_length=8, max_length=80)


class OrderPreviewOut(BaseModel):
    cart: CartOut
    fulfilment: str
    delivery: DeliveryQuoteOut | None = None
    delivery_charge: float
    total: float
    can_place: bool
    blockers: list[str] = []
    payment_methods: dict[str, bool]


class OrderItemOut(ORMModel):
    id: int
    product_id: int | None = None
    variant_id: int | None = None
    combo_id: int | None = None
    product_name: str
    product_slug: str | None = None
    variant_label: str | None = None
    sku: str | None = None
    image_url: str | None = None
    unit_price: float
    mrp: float
    quantity: int
    line_total: float


class PaymentOut(ORMModel):
    id: int
    order_id: int
    method: str
    gateway: str | None = None
    status: str
    amount: float
    currency: str
    gateway_order_id: str | None = None
    gateway_payment_id: str | None = None
    gateway_method: str | None = None
    failure_reason: str | None = None
    paid_at: datetime | None = None
    created_at: datetime


class RefundOut(ORMModel):
    id: int
    order_id: int
    payment_id: int | None = None
    amount: float
    reason: str | None = None
    status: str
    gateway_refund_id: str | None = None
    created_at: datetime


class DeliveryOut(ORMModel):
    status: str
    provider: str | None = None
    distance_km: float | None = None
    duration_min: float | None = None
    charge: float
    assigned_to: str | None = None
    assigned_phone: str | None = None
    tracking_note: str | None = None
    dispatched_at: datetime | None = None
    delivered_at: datetime | None = None


class OrderOut(ORMModel):
    id: int
    order_number: str
    status: str
    payment_status: str
    payment_method: str
    fulfilment: str
    items: list[OrderItemOut] = []
    item_count: int = 0
    subtotal: float
    combo_discount: float
    coupon_code: str | None = None
    coupon_discount: float
    delivery_charge: float
    delivery_distance_km: float | None = None
    total: float
    customer_name: str
    customer_phone: str
    customer_email: str | None = None
    address: dict[str, Any] | None = None
    notes: str | None = None
    delivery: DeliveryOut | None = None
    payments: list[PaymentOut] = []
    refunds: list[RefundOut] = []
    can_cancel: bool = False
    cancel_reason: str | None = None
    created_at: datetime
    placed_at: datetime | None = None
    cancelled_at: datetime | None = None


class OrderSummaryOut(ORMModel):
    id: int
    order_number: str
    status: str
    payment_status: str
    payment_method: str
    fulfilment: str
    item_count: int = 0
    total: float
    customer_name: str
    customer_phone: str
    created_at: datetime


class OrderTrackOut(BaseModel):
    order_number: str
    status: str
    payment_status: str
    payment_method: str
    fulfilment: str
    item_count: int
    total: float
    delivery_status: str | None = None
    dispatched_at: datetime | None = None
    delivered_at: datetime | None = None
    created_at: datetime


class OrderCancelIn(BaseModel):
    reason: str | None = Field(default=None, max_length=500)


# ---------- Payments ----------
class PaymentCreateIn(BaseModel):
    order_id: int | None = None
    order_number: str | None = None


class PaymentCreateOut(BaseModel):
    gateway: str
    key_id: str
    gateway_order_id: str
    amount: int  # in paise, as the gateway expects
    currency: str
    order_number: str
    name: str
    description: str
    prefill: dict[str, str | None]


class PaymentVerifyIn(BaseModel):
    razorpay_order_id: str = Field(min_length=5, max_length=80)
    razorpay_payment_id: str = Field(min_length=5, max_length=80)
    razorpay_signature: str = Field(min_length=10, max_length=200)


class PaymentVerifyOut(BaseModel):
    status: str
    order: OrderOut


# ---------- Admin order actions ----------
class OrderStatusIn(BaseModel):
    status: str
    note: str | None = Field(default=None, max_length=500)


class DeliveryAssignIn(BaseModel):
    assigned_to: str | None = Field(default=None, max_length=120)
    assigned_phone: str | None = None
    status: str | None = None
    tracking_note: str | None = Field(default=None, max_length=500)

    @field_validator("assigned_phone")
    @classmethod
    def _phone(cls, v):
        return normalise_phone(v) if v else None


class RefundIn(BaseModel):
    amount: float | None = Field(default=None, gt=0)
    reason: str | None = Field(default=None, max_length=500)
    restore_stock: bool = False
