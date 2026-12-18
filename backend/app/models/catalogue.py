from datetime import date, datetime

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, enum_check
from app.models.enums import Department, DeviceStatus, SyncStatus


class Brand(Base, TimestampMixin):
    __tablename__ = "brands"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    slug: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    logo_url: Mapped[str | None] = mapped_column(String(1000))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class Category(Base, TimestampMixin):
    __tablename__ = "categories"
    __table_args__ = (enum_check("department", Department),)

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    slug: Mapped[str] = mapped_column(String(140), unique=True, nullable=False)
    department: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    parent_id: Mapped[int | None] = mapped_column(ForeignKey("categories.id", ondelete="SET NULL"))
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class ServiceCategory(Base, TimestampMixin):
    __tablename__ = "service_categories"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    slug: Mapped[str] = mapped_column(String(140), unique=True, nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class GlobalDevice(Base, TimestampMixin):
    """Catalogue of device models discovered from external sources.

    A row here is NOT a product on sale: admin approves the entry, then separately creates a
    product with the shop's real price and stock.
    """

    __tablename__ = "global_devices"
    __table_args__ = (
        UniqueConstraint("brand_key", "model_key", name="uq_global_devices_brand_model"),
        UniqueConstraint("source", "source_id", name="uq_global_devices_source_ref"),
        enum_check("status", DeviceStatus),
        Index("ix_global_devices_status_seen", "status", "first_seen_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    brand_id: Mapped[int | None] = mapped_column(ForeignKey("brands.id", ondelete="SET NULL"), index=True)
    brand_name: Mapped[str] = mapped_column(String(100), nullable=False)
    brand_key: Mapped[str] = mapped_column(String(100), nullable=False)
    model_name: Mapped[str] = mapped_column(String(200), nullable=False, index=True)
    model_key: Mapped[str] = mapped_column(String(200), nullable=False)
    device_type: Mapped[str | None] = mapped_column(String(40))
    announced: Mapped[str | None] = mapped_column(String(120))
    release_status: Mapped[str | None] = mapped_column(String(200))
    release_date: Mapped[date | None] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(30), default=DeviceStatus.discovered.value, nullable=False)
    verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    india_available: Mapped[bool | None] = mapped_column(Boolean)  # None = not verified yet
    source: Mapped[str] = mapped_column(String(60), nullable=False)
    source_id: Mapped[str | None] = mapped_column(String(100))
    source_url: Mapped[str | None] = mapped_column(String(1000))
    source_image_url: Mapped[str | None] = mapped_column(String(1000))
    image_licensed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    first_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    last_synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    reviewed_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    review_note: Mapped[str | None] = mapped_column(Text)

    specification: Mapped["DeviceSpecification | None"] = relationship(
        back_populates="device", uselist=False, cascade="all, delete-orphan", lazy="joined"
    )
    variants: Mapped[list["DeviceVariant"]] = relationship(
        back_populates="device", cascade="all, delete-orphan", lazy="selectin", order_by="DeviceVariant.id"
    )

    @property
    def name(self) -> str:
        if self.model_name.lower().startswith(self.brand_name.lower()):
            return self.model_name
        return f"{self.brand_name} {self.model_name}"

    @property
    def image_url(self) -> str | None:
        return self.source_image_url if self.image_licensed else None

    @property
    def highlights(self) -> dict:
        return (self.specification.highlights if self.specification else None) or {}

    @property
    def specs(self) -> dict:
        return (self.specification.specs if self.specification else None) or {}


class DeviceSpecification(Base, TimestampMixin):
    __tablename__ = "device_specifications"

    id: Mapped[int] = mapped_column(primary_key=True)
    device_id: Mapped[int] = mapped_column(
        ForeignKey("global_devices.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    highlights: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    specs: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    chipset: Mapped[str | None] = mapped_column(String(200))
    os: Mapped[str | None] = mapped_column(String(200))
    display_inches: Mapped[float | None] = mapped_column(Float)
    battery_mah: Mapped[int | None] = mapped_column(Integer)
    main_camera_mp: Mapped[float | None] = mapped_column(Float)
    selfie_camera_mp: Mapped[float | None] = mapped_column(Float)
    checksum: Mapped[str | None] = mapped_column(String(64))
    source: Mapped[str | None] = mapped_column(String(60))
    fetched_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    device: Mapped[GlobalDevice] = relationship(back_populates="specification")


class DeviceVariant(Base, TimestampMixin):
    __tablename__ = "device_variants"
    __table_args__ = (UniqueConstraint("device_id", "ram_gb", "storage_gb", name="uq_device_variants_combo"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    device_id: Mapped[int] = mapped_column(ForeignKey("global_devices.id", ondelete="CASCADE"), nullable=False, index=True)
    ram_gb: Mapped[float] = mapped_column(Float, nullable=False)
    storage_gb: Mapped[float] = mapped_column(Float, nullable=False)
    label: Mapped[str] = mapped_column(String(60), nullable=False)

    device: Mapped[GlobalDevice] = relationship(back_populates="variants")


class CatalogueSyncLog(Base):
    __tablename__ = "catalogue_sync_logs"
    __table_args__ = (enum_check("status", SyncStatus),)

    id: Mapped[int] = mapped_column(primary_key=True)
    source: Mapped[str] = mapped_column(String(60), nullable=False)
    trigger: Mapped[str] = mapped_column(String(20), nullable=False)  # scheduled | manual | cron
    status: Mapped[str] = mapped_column(String(20), nullable=False)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False, index=True)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    devices_seen: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    devices_added: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    devices_updated: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    errors: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)
    message: Mapped[str | None] = mapped_column(Text)
    triggered_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
