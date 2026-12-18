from datetime import date, datetime
from typing import Any

from pydantic import BaseModel, Field

from app.schemas.common import ORMModel, Ref


class BrandOut(ORMModel):
    id: int
    name: str
    slug: str
    logo_url: str | None = None
    sort_order: int = 0
    is_active: bool = True
    product_count: int = 0


class CategoryOut(ORMModel):
    id: int
    name: str
    slug: str
    department: str
    parent_id: int | None = None
    sort_order: int = 0
    is_active: bool = True
    product_count: int = 0


class ServiceCategoryOut(ORMModel):
    id: int
    name: str
    slug: str
    description: str | None = None
    is_active: bool = True
    sort_order: int = 0


class BrandIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    slug: str | None = Field(default=None, max_length=120)
    logo_url: str | None = None
    is_active: bool = True
    sort_order: int = 0


class CategoryIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    slug: str | None = Field(default=None, max_length=140)
    department: str = Field(pattern="^(mobiles|accessories|gadgets)$")
    parent_id: int | None = None
    is_active: bool = True
    sort_order: int = 0


class ServiceCategoryIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    slug: str | None = None
    description: str | None = None
    is_active: bool = True
    sort_order: int = 0


class DeviceVariantOut(ORMModel):
    id: int
    ram_gb: float
    storage_gb: float
    label: str


class DeviceOut(ORMModel):
    """Entry of the global device catalogue (not a product on sale)."""

    id: int
    name: str
    brand_id: int | None = None
    brand_name: str
    model_name: str
    device_type: str | None = None
    announced: str | None = None
    release_status: str | None = None
    release_date: date | None = None
    status: str
    verified: bool
    india_available: bool | None = None
    image_url: str | None = None
    source: str
    source_url: str | None = None
    highlights: dict[str, Any] = {}
    first_seen_at: datetime
    last_synced_at: datetime | None = None


class DeviceDetailOut(DeviceOut):
    specs: dict[str, Any] = {}
    variants: list[DeviceVariantOut] = []
    source_image_url: str | None = None
    image_licensed: bool = False
    review_note: str | None = None
    reviewed_at: datetime | None = None


class CompareRow(BaseModel):
    group: str
    label: str
    values: list[str | None]
    differs: bool


class DeviceCompareOut(BaseModel):
    devices: list[DeviceOut]
    rows: list[CompareRow]


class DeviceReviewIn(BaseModel):
    note: str | None = None
    india_available: bool | None = None
    verified: bool | None = None
    image_licensed: bool | None = None


class SyncLogOut(ORMModel):
    id: int
    source: str
    trigger: str
    status: str
    started_at: datetime
    finished_at: datetime | None = None
    devices_seen: int
    devices_added: int
    devices_updated: int
    errors: list[Any] = []
    message: str | None = None


class BannerIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    subtitle: str | None = None
    image_url: str | None = None
    link_url: str | None = None
    placement: str = "home"
    sort_order: int = 0
    is_active: bool = True
    starts_at: datetime | None = None
    ends_at: datetime | None = None


class BannerOut(ORMModel):
    id: int
    title: str
    subtitle: str | None = None
    image_url: str | None = None
    link_url: str | None = None
    placement: str
    sort_order: int
    is_active: bool
    starts_at: datetime | None = None
    ends_at: datetime | None = None


__all__ = ["Ref"]
