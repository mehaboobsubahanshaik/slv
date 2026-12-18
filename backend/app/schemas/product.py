from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field, model_validator

from app.schemas.common import ORMModel, Ref

DEPARTMENT_RE = "^(mobiles|accessories|gadgets)$"
STATUS_RE = "^(discovered|awaiting_verification|approved|available|out_of_stock|discontinued)$"


class VariantOut(ORMModel):
    id: int
    sku: str
    colour: str | None = None
    ram: str | None = None
    storage: str | None = None
    label: str
    mrp: float
    price: float
    discount_percent: int
    stock: int
    in_stock: bool
    is_default: bool
    is_active: bool = True


class ImageOut(ORMModel):
    id: int
    url: str
    alt: str | None = None
    sort_order: int = 0
    is_primary: bool = False


class ProductListItem(ORMModel):
    id: int
    slug: str
    name: str
    model: str | None = None
    department: str
    status: str
    brand: Ref | None = None
    category: Ref | None = None
    image_url: str | None = None
    price: float | None = None
    mrp: float | None = None
    discount_percent: int = 0
    in_stock: bool
    purchasable: bool
    default_variant_id: int | None = None
    variant_count: int = 0
    is_demo: bool
    is_featured: bool
    is_new_arrival: bool = False
    created_at: datetime


class RatingSummary(BaseModel):
    average: float | None = None
    count: int = 0


class SourceOut(ORMModel):
    id: int
    source_type: str
    source_name: str
    source_url: str | None = None
    verified: bool


class ProductDetail(ProductListItem):
    description: str
    specs: dict[str, Any] = {}
    warranty: str | None = None
    images: list[ImageOut] = []
    variants: list[VariantOut] = []
    rating: RatingSummary = RatingSummary()
    related: list[ProductListItem] = []
    global_device_id: int | None = None


class AdminVariantOut(VariantOut):
    low_stock_threshold: int = 0


class AdminProductOut(ProductDetail):
    variants: list[AdminVariantOut] = []  # includes inactive variants
    total_stock: int = 0
    units_sold: int = 0
    archived_at: datetime | None = None
    updated_at: datetime
    sources: list[SourceOut] = []


class ProductCompareOut(BaseModel):
    products: list[ProductDetail]
    spec_keys: list[str]


class VariantIn(BaseModel):
    sku: str | None = Field(default=None, max_length=80)
    colour: str | None = Field(default=None, max_length=60)
    ram: str | None = Field(default=None, max_length=30)
    storage: str | None = Field(default=None, max_length=30)
    mrp: float = Field(ge=0)
    price: float = Field(ge=0)
    is_default: bool = False
    is_active: bool = True
    stock: int = Field(default=0, ge=0)
    low_stock_threshold: int = Field(default=2, ge=0)

    @model_validator(mode="after")
    def _price_le_mrp(self):
        if self.price > self.mrp:
            raise ValueError("Selling price cannot be higher than MRP")
        return self


class VariantUpdateIn(BaseModel):
    sku: str | None = Field(default=None, max_length=80)
    colour: str | None = None
    ram: str | None = None
    storage: str | None = None
    mrp: float | None = Field(default=None, ge=0)
    price: float | None = Field(default=None, ge=0)
    is_default: bool | None = None
    is_active: bool | None = None


class InventoryIn(BaseModel):
    quantity: int | None = Field(default=None, ge=0)
    adjust_by: int | None = None
    low_stock_threshold: int | None = Field(default=None, ge=0)

    @model_validator(mode="after")
    def _one(self):
        if self.quantity is None and self.adjust_by is None and self.low_stock_threshold is None:
            raise ValueError("Provide quantity, adjust_by or low_stock_threshold")
        return self


class ProductIn(BaseModel):
    name: str = Field(min_length=2, max_length=250)
    slug: str | None = Field(default=None, max_length=280)
    brand_id: int | None = None
    category_id: int | None = None
    department: str = Field(pattern=DEPARTMENT_RE)
    model: str | None = Field(default=None, max_length=200)
    description: str = ""
    specs: dict[str, Any] = {}
    warranty: str | None = None
    status: str = Field(default="approved", pattern=STATUS_RE)
    is_featured: bool = False
    is_new_arrival: bool = False
    global_device_id: int | None = None
    variants: list[VariantIn] = []
    image_urls: list[str] = []


class ProductUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=250)
    slug: str | None = None
    brand_id: int | None = None
    category_id: int | None = None
    department: str | None = Field(default=None, pattern=DEPARTMENT_RE)
    model: str | None = None
    description: str | None = None
    specs: dict[str, Any] | None = None
    warranty: str | None = None
    status: str | None = Field(default=None, pattern=STATUS_RE)
    is_featured: bool | None = None
    is_new_arrival: bool | None = None


class ImageUrlIn(BaseModel):
    url: str = Field(min_length=8, max_length=1000)
    alt: str | None = None
    is_primary: bool = False


class ImageUpdateIn(BaseModel):
    alt: str | None = None
    sort_order: int | None = None
    is_primary: bool | None = None


class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    title: str | None = Field(default=None, max_length=200)
    body: str | None = Field(default=None, max_length=4000)


class ReviewOut(ORMModel):
    id: int
    product_id: int
    rating: int
    title: str | None = None
    body: str | None = None
    author_name: str
    is_approved: bool = True
    created_at: datetime


class LowStockItem(BaseModel):
    variant_id: int
    product_id: int
    product_name: str
    variant_label: str
    sku: str
    stock: int
    low_stock_threshold: int
