from datetime import date, datetime
from typing import Any

from pydantic import BaseModel, Field

from app.schemas.catalogue import ServiceCategoryOut
from app.schemas.common import ORMModel


class RepairCreateIn(BaseModel):
    brand_id: int | None = None
    brand_name: str | None = Field(default=None, max_length=100)
    model: str = Field(min_length=1, max_length=200)
    service_category_id: int | None = None
    service_category_slug: str | None = None
    issue_description: str = Field(min_length=5, max_length=4000)
    photos: list[str] = Field(default=[], max_length=6)
    preferred_date: date | None = None
    service_mode: str = Field(default="store_visit", pattern="^(store_visit|pickup_drop)$")
    address_id: int | None = None


class RepairUpdateOut(ORMModel):
    id: int
    status: str
    note: str | None = None
    created_at: datetime


class RepairOut(ORMModel):
    id: int
    ticket_number: str
    status: str
    brand_id: int | None = None
    brand_name: str
    model: str
    service_category: ServiceCategoryOut | None = None
    issue_description: str
    photos: list[str] = []
    preferred_date: date | None = None
    service_mode: str
    address: dict[str, Any] | None = None
    estimate_amount: float | None = None
    estimate_note: str | None = None
    estimate_approved: bool | None = None
    awaiting_customer_approval: bool = False
    final_charge: float | None = None
    diagnosis: str | None = None
    technician_name: str | None = None
    estimated_completion: date | None = None
    customer_name: str
    customer_phone: str
    updates: list[RepairUpdateOut] = []
    can_cancel: bool = False
    is_open: bool = True
    created_at: datetime
    updated_at: datetime


class RepairTrackOut(BaseModel):
    ticket_number: str
    status: str
    brand_name: str
    model: str
    service: str | None = None
    estimate_amount: float | None = None
    estimate_approved: bool | None = None
    estimated_completion: date | None = None
    updates: list[RepairUpdateOut] = []
    created_at: datetime


class EstimateResponseIn(BaseModel):
    approve: bool
    note: str | None = Field(default=None, max_length=500)


class AdminRepairUpdateIn(BaseModel):
    status: str | None = None
    note: str | None = Field(default=None, max_length=2000)
    note_visible_to_customer: bool = True
    technician_id: int | None = None
    technician_name: str | None = Field(default=None, max_length=120)
    estimate_amount: float | None = Field(default=None, ge=0)
    estimate_note: str | None = Field(default=None, max_length=2000)
    diagnosis: str | None = Field(default=None, max_length=4000)
    estimated_completion: date | None = None
    final_charge: float | None = Field(default=None, ge=0)


class UploadOut(BaseModel):
    urls: list[str]
