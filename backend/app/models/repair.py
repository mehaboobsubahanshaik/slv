from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Index, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, Money, TimestampMixin, enum_check
from app.models.catalogue import ServiceCategory
from app.models.enums import REPAIR_CLOSED_STATUSES, RepairStatus, ServiceMode


class RepairRequest(Base, TimestampMixin):
    __tablename__ = "repair_requests"
    __table_args__ = (
        enum_check("status", RepairStatus),
        enum_check("service_mode", ServiceMode, "service_mode_valid"),
        Index("ix_repair_requests_status_created", "status", "created_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    ticket_number: Mapped[str] = mapped_column(String(24), unique=True, nullable=False)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    brand_id: Mapped[int | None] = mapped_column(ForeignKey("brands.id", ondelete="SET NULL"))
    brand_name: Mapped[str] = mapped_column(String(100), nullable=False)
    model: Mapped[str] = mapped_column(String(200), nullable=False)
    service_category_id: Mapped[int | None] = mapped_column(ForeignKey("service_categories.id", ondelete="SET NULL"))
    issue_description: Mapped[str] = mapped_column(Text, nullable=False)
    photos: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)
    preferred_date: Mapped[date | None] = mapped_column(Date)
    service_mode: Mapped[str] = mapped_column(String(20), default=ServiceMode.store_visit.value, nullable=False)
    address: Mapped[dict | None] = mapped_column(JSONB)
    status: Mapped[str] = mapped_column(String(32), default=RepairStatus.booking_received.value, nullable=False)

    # Estimates stay estimates until the customer approves them.
    estimate_amount: Mapped[Decimal | None] = mapped_column(Money)
    estimate_note: Mapped[str | None] = mapped_column(Text)
    estimate_approved: Mapped[bool | None] = mapped_column(Boolean)
    estimate_responded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    final_charge: Mapped[Decimal | None] = mapped_column(Money)
    diagnosis: Mapped[str | None] = mapped_column(Text)
    technician_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    technician_name: Mapped[str | None] = mapped_column(String(120))
    estimated_completion: Mapped[date | None] = mapped_column(Date)

    customer_name: Mapped[str] = mapped_column(String(200), nullable=False)
    customer_phone: Mapped[str] = mapped_column(String(15), nullable=False)

    service_category: Mapped[ServiceCategory | None] = relationship(lazy="joined")
    updates: Mapped[list["RepairUpdate"]] = relationship(
        back_populates="repair", cascade="all, delete-orphan", lazy="selectin", order_by="RepairUpdate.id"
    )

    @property
    def is_open(self) -> bool:
        return self.status not in REPAIR_CLOSED_STATUSES

    @property
    def can_cancel(self) -> bool:
        return self.status in (RepairStatus.booking_received.value, RepairStatus.estimate_shared.value,
                               RepairStatus.customer_approval_pending.value)

    @property
    def awaiting_customer_approval(self) -> bool:
        return (
            self.estimate_amount is not None
            and self.estimate_approved is None
            and self.status in (RepairStatus.estimate_shared.value, RepairStatus.customer_approval_pending.value)
        )


class RepairUpdate(Base):
    __tablename__ = "repair_updates"

    id: Mapped[int] = mapped_column(primary_key=True)
    repair_id: Mapped[int] = mapped_column(ForeignKey("repair_requests.id", ondelete="CASCADE"), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False)
    note: Mapped[str | None] = mapped_column(Text)
    is_customer_visible: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    repair: Mapped[RepairRequest] = relationship(back_populates="updates")
