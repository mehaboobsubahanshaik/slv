"""allow payment status 'cancelled' (order cancelled / expired before any money was taken)

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-16 13:50:00
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0002"
down_revision: Union[str, None] = "0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

OLD = "('pending', 'paid', 'failed', 'refunded')"
NEW = "('pending', 'paid', 'failed', 'refunded', 'cancelled')"


def _swap(values: str) -> None:
    op.drop_constraint(op.f("ck_orders_payment_status_valid"), "orders", type_="check")
    op.create_check_constraint(op.f("ck_orders_payment_status_valid"), "orders", f"payment_status IN {values}")
    op.drop_constraint(op.f("ck_payments_status_valid"), "payments", type_="check")
    op.create_check_constraint(op.f("ck_payments_status_valid"), "payments", f"status IN {values}")


def upgrade() -> None:
    _swap(NEW)


def downgrade() -> None:
    op.execute("UPDATE orders SET payment_status = 'failed' WHERE payment_status = 'cancelled'")
    op.execute("UPDATE payments SET status = 'failed' WHERE status = 'cancelled'")
    _swap(OLD)
