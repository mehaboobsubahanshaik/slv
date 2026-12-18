from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, Money, TimestampMixin, enum_check
from app.models.catalogue import Brand, Category
from app.models.enums import Department, ProductStatus


class Product(Base, TimestampMixin):
    __tablename__ = "products"
    __table_args__ = (
        enum_check("department", Department),
        enum_check("status", ProductStatus),
        Index("ix_products_listing", "department", "status", "created_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(250), nullable=False, index=True)
    slug: Mapped[str] = mapped_column(String(280), unique=True, nullable=False)
    brand_id: Mapped[int | None] = mapped_column(ForeignKey("brands.id", ondelete="SET NULL"), index=True)
    category_id: Mapped[int | None] = mapped_column(ForeignKey("categories.id", ondelete="SET NULL"), index=True)
    department: Mapped[str] = mapped_column(String(20), nullable=False)
    model: Mapped[str | None] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    specs: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    warranty: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(30), default=ProductStatus.approved.value, nullable=False, index=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_new_arrival: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    global_device_id: Mapped[int | None] = mapped_column(ForeignKey("global_devices.id", ondelete="SET NULL"))
    units_sold: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    brand: Mapped[Brand | None] = relationship(lazy="joined")
    category: Mapped[Category | None] = relationship(lazy="joined")
    variants: Mapped[list["ProductVariant"]] = relationship(
        back_populates="product", cascade="all, delete-orphan", lazy="selectin", order_by="ProductVariant.id"
    )
    images: Mapped[list["ProductImage"]] = relationship(
        back_populates="product", cascade="all, delete-orphan", lazy="selectin",
        order_by="(ProductImage.sort_order, ProductImage.id)",
    )
    sources: Mapped[list["ProductSource"]] = relationship(
        back_populates="product", cascade="all, delete-orphan", lazy="select"
    )

    # ---- derived, read-only helpers used by the API schemas ----
    @property
    def active_variants(self) -> list["ProductVariant"]:
        return [v for v in self.variants if v.is_active]

    @property
    def default_variant(self) -> "ProductVariant | None":
        variants = self.active_variants
        if not variants:
            return None
        for v in variants:
            if v.is_default:
                return v
        return min(variants, key=lambda v: v.price)

    @property
    def default_variant_id(self) -> int | None:
        v = self.default_variant
        return v.id if v else None

    @property
    def price(self) -> Decimal | None:
        v = self.default_variant
        return v.price if v else None

    @property
    def mrp(self) -> Decimal | None:
        v = self.default_variant
        return v.mrp if v else None

    @property
    def discount_percent(self) -> int:
        v = self.default_variant
        return v.discount_percent if v else 0

    @property
    def total_stock(self) -> int:
        return sum(v.stock for v in self.active_variants)

    @property
    def purchasable(self) -> bool:
        return self.status == ProductStatus.available.value and self.archived_at is None

    @property
    def in_stock(self) -> bool:
        return self.purchasable and self.total_stock > 0

    @property
    def image_url(self) -> str | None:
        if not self.images:
            return None
        for img in self.images:
            if img.is_primary:
                return img.url
        return self.images[0].url

    @property
    def variant_count(self) -> int:
        return len(self.active_variants)

    def sync_stock_status(self) -> None:
        """Flip available <-> out_of_stock to follow real inventory (other statuses are admin-managed)."""
        if self.status == ProductStatus.available.value and self.total_stock <= 0:
            self.status = ProductStatus.out_of_stock.value
        elif self.status == ProductStatus.out_of_stock.value and self.total_stock > 0:
            self.status = ProductStatus.available.value


class ProductVariant(Base, TimestampMixin):
    __tablename__ = "product_variants"
    __table_args__ = (
        CheckConstraint("price >= 0 AND mrp >= 0", name="price_non_negative"),
        CheckConstraint("price <= mrp", name="price_not_above_mrp"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True)
    sku: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    colour: Mapped[str | None] = mapped_column(String(60))
    ram: Mapped[str | None] = mapped_column(String(30))
    storage: Mapped[str | None] = mapped_column(String(30))
    mrp: Mapped[Decimal] = mapped_column(Money, nullable=False)
    price: Mapped[Decimal] = mapped_column(Money, nullable=False)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    product: Mapped[Product] = relationship(back_populates="variants")
    inventory: Mapped["Inventory | None"] = relationship(
        back_populates="variant", uselist=False, cascade="all, delete-orphan", lazy="joined"
    )

    @property
    def stock(self) -> int:
        if not self.inventory:
            return 0
        return max(0, self.inventory.quantity - self.inventory.reserved)

    @property
    def in_stock(self) -> bool:
        return self.is_active and self.stock > 0

    @property
    def low_stock_threshold(self) -> int:
        return self.inventory.low_stock_threshold if self.inventory else 0

    @property
    def discount_percent(self) -> int:
        if not self.mrp or self.mrp <= 0 or self.price >= self.mrp:
            return 0
        return int(round(float((self.mrp - self.price) / self.mrp) * 100))

    @property
    def label(self) -> str:
        memory = " / ".join(p for p in (self.ram, self.storage) if p)
        return " · ".join(p for p in (memory, self.colour) if p) or "Standard"


class Inventory(Base):
    __tablename__ = "inventory"
    __table_args__ = (
        CheckConstraint("quantity >= 0", name="quantity_non_negative"),
        CheckConstraint("reserved >= 0 AND reserved <= quantity", name="reserved_within_quantity"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    variant_id: Mapped[int] = mapped_column(
        ForeignKey("product_variants.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    quantity: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    reserved: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    low_stock_threshold: Mapped[int] = mapped_column(Integer, default=2, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    variant: Mapped[ProductVariant] = relationship(back_populates="inventory")


class ProductImage(Base, TimestampMixin):
    __tablename__ = "product_images"

    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True)
    url: Mapped[str] = mapped_column(String(1000), nullable=False)
    alt: Mapped[str | None] = mapped_column(String(250))
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_primary: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    product: Mapped[Product] = relationship(back_populates="images")


class ProductSource(Base, TimestampMixin):
    """Where a product's information came from (manufacturer page, supplier feed, catalogue API, admin)."""

    __tablename__ = "product_sources"

    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True)
    source_type: Mapped[str] = mapped_column(String(40), nullable=False)  # manufacturer | supplier | catalogue_api | admin
    source_name: Mapped[str] = mapped_column(String(120), nullable=False)
    source_url: Mapped[str | None] = mapped_column(String(1000))
    external_id: Mapped[str | None] = mapped_column(String(120))
    verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    last_checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    product: Mapped[Product] = relationship(back_populates="sources")


class PriceHistory(Base):
    __tablename__ = "price_history"

    id: Mapped[int] = mapped_column(primary_key=True)
    variant_id: Mapped[int] = mapped_column(ForeignKey("product_variants.id", ondelete="CASCADE"), nullable=False, index=True)
    mrp: Mapped[Decimal] = mapped_column(Money, nullable=False)
    price: Mapped[Decimal] = mapped_column(Money, nullable=False)
    changed_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    changed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class Review(Base, TimestampMixin):
    __tablename__ = "reviews"
    __table_args__ = (
        UniqueConstraint("product_id", "user_id", name="uq_reviews_product_user"),
        CheckConstraint("rating BETWEEN 1 AND 5", name="rating_range"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    order_id: Mapped[int | None] = mapped_column(ForeignKey("orders.id", ondelete="SET NULL"))
    rating: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    title: Mapped[str | None] = mapped_column(String(200))
    body: Mapped[str | None] = mapped_column(Text)
    is_approved: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    user: Mapped["User"] = relationship(lazy="joined")  # noqa: F821

    @property
    def author_name(self) -> str:
        name = (self.user.name if self.user else "") or "SLV customer"
        return name.split(" ")[0]
