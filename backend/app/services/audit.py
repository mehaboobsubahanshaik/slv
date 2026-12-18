"""Audit trail for staff / admin mutations."""
from typing import Any

from fastapi import Request
from sqlalchemy.orm import Session

from app.core.deps import client_ip
from app.models.misc import AuditLog
from app.models.user import User


def record(
    db: Session,
    actor: User | None,
    action: str,
    entity_type: str,
    entity_id: Any = None,
    details: dict | None = None,
    request: Request | None = None,
) -> None:
    db.add(
        AuditLog(
            actor_id=actor.id if actor else None,
            actor_email=actor.email if actor else None,
            action=action,
            entity_type=entity_type,
            entity_id=str(entity_id) if entity_id is not None else None,
            details=details or {},
            ip_address=client_ip(request) if request else None,
        )
    )
