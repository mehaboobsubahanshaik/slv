from datetime import datetime
from typing import Any

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.core.utils import normalise_phone
from app.schemas.catalogue import BannerOut
from app.schemas.commerce import DeliverySlab, OrderSummaryOut
from app.schemas.common import ORMModel
from app.schemas.product import LowStockItem


class NotificationOut(ORMModel):
    id: int
    type: str
    title: str
    body: str
    data: dict[str, Any] = {}
    is_read: bool
    audience: str
    created_at: datetime


class NotificationListOut(BaseModel):
    items: list[NotificationOut]
    unread: int


class EnquiryIn(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    phone: str
    email: EmailStr | None = None
    subject: str | None = Field(default=None, max_length=200)
    message: str = Field(min_length=3, max_length=4000)

    @field_validator("phone")
    @classmethod
    def _phone(cls, v):
        return normalise_phone(v)


class FeedbackIn(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    phone: str | None = None
    email: EmailStr | None = None
    message: str = Field(min_length=3, max_length=4000)
    rating: int | None = Field(default=None, ge=1, le=5)

    @field_validator("phone")
    @classmethod
    def _phone(cls, v):
        return normalise_phone(v) if v else None


class RechargeEnquiryIn(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    phone: str
    mobile_number: str
    operator: str = Field(min_length=2, max_length=60)
    recharge_type: str = Field(default="prepaid", max_length=30)
    amount: float | None = Field(default=None, gt=0, le=10000)
    note: str | None = Field(default=None, max_length=500)

    @field_validator("phone", "mobile_number")
    @classmethod
    def _phone(cls, v):
        return normalise_phone(v)


class EnquiryOut(ORMModel):
    id: int
    type: str
    name: str
    phone: str | None = None
    email: str | None = None
    subject: str | None = None
    message: str
    data: dict[str, Any] = {}
    status: str
    staff_note: str | None = None
    created_at: datetime


class EnquiryAck(BaseModel):
    id: int
    message: str


class EnquiryUpdateIn(BaseModel):
    status: str | None = Field(default=None, pattern="^(new|in_progress|closed)$")
    staff_note: str | None = Field(default=None, max_length=2000)


# ---------- Store (public) ----------
class DeliveryInfo(BaseModel):
    enabled: bool
    provider_ready: bool
    slabs: list[DeliverySlab]
    beyond_last_slab: dict[str, Any]
    note: str | None = None


class StoreOut(BaseModel):
    business_name: str
    brand_name: str
    address: str
    phones: list[str]
    whatsapp: str | None = None
    email: str | None = None
    maps_url: str | None = None
    hours: Any | None = None
    delivery: DeliveryInfo
    payment_methods: dict[str, bool]
    services: dict[str, Any]
    policies: dict[str, str]
    faqs: list[dict[str, Any]]
    has_demo_data: bool
    google_login_enabled: bool
    dev_login_enabled: bool


# ---------- Admin ----------
class RevenuePoint(BaseModel):
    date: str
    revenue: float
    orders: int


class DashboardOut(BaseModel):
    sales_total: float
    sales_today: float
    orders_total: int
    orders_today: int
    orders_pending: int
    orders_completed: int
    orders_cancelled: int
    customers_total: int
    products_total: int
    products_available: int
    low_stock_count: int
    low_stock: list[LowStockItem]
    repairs_total: int
    repairs_open: int
    devices_awaiting_review: int
    enquiries_new: int
    recent_orders: list[OrderSummaryOut]
    revenue_series: list[RevenuePoint]
    has_demo_data: bool


class RevenueReportOut(BaseModel):
    days: int
    total_revenue: float
    total_orders: int
    series: list[RevenuePoint]


class SettingsOut(BaseModel):
    store_info: dict[str, Any]
    delivery: dict[str, Any]
    origin: dict[str, Any]
    payments: dict[str, Any]
    services: dict[str, Any]
    policies: dict[str, Any]
    faqs: list[dict[str, Any]]
    integrations: dict[str, Any]


class SettingsUpdateIn(BaseModel):
    store_info: dict[str, Any] | None = None
    delivery: dict[str, Any] | None = None
    origin: dict[str, Any] | None = None
    payments: dict[str, Any] | None = None
    services: dict[str, Any] | None = None
    policies: dict[str, Any] | None = None
    faqs: list[dict[str, Any]] | None = None


class AdminUserOut(BaseModel):
    id: int
    email: str
    name: str
    role: str
    phone: str | None = None
    is_active: bool
    designation: str | None = None
    is_technician: bool = False
    orders_count: int = 0
    created_at: datetime
    last_login_at: datetime | None = None


class RoleUpdateIn(BaseModel):
    role: str = Field(pattern="^(customer|staff|admin)$")
    designation: str | None = Field(default=None, max_length=100)
    is_technician: bool = False
    is_active: bool | None = None


class AuditLogOut(ORMModel):
    id: int
    actor_id: int | None = None
    actor_email: str | None = None
    action: str
    entity_type: str
    entity_id: str | None = None
    details: dict[str, Any] = {}
    ip_address: str | None = None
    created_at: datetime


class DemoPurgeOut(BaseModel):
    products: int
    combos: int
    coupons: int
    message: str


class HomeOut(BaseModel):
    banners: list[BannerOut]
