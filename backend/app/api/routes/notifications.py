from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, or_, select, update

from app.core.deps import CurrentUser, DbSession
from app.models.misc import Notification
from app.schemas.common import Message
from app.schemas.misc import NotificationListOut, NotificationOut

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


def _scope(user):
    """Customers see their own notifications; staff additionally see shop-wide admin notifications."""
    own = Notification.user_id == user.id
    if user.is_staff:
        return or_(own, Notification.audience == "admin")
    return own


@router.get("", response_model=NotificationListOut)
def list_notifications(
    user: CurrentUser, db: DbSession, unread_only: bool = False, limit: int = Query(30, ge=1, le=100)
):
    stmt = select(Notification).where(_scope(user))
    if unread_only:
        stmt = stmt.where(Notification.is_read.is_(False))
    items = db.scalars(stmt.order_by(Notification.id.desc()).limit(limit)).all()
    unread = db.scalar(
        select(func.count(Notification.id)).where(_scope(user), Notification.is_read.is_(False))
    ) or 0
    return NotificationListOut(items=[NotificationOut.model_validate(n) for n in items], unread=unread)


@router.post("/{notification_id}/read", response_model=Message)
def mark_read(notification_id: int, user: CurrentUser, db: DbSession):
    n = db.get(Notification, notification_id)
    if n is None or not (n.user_id == user.id or (n.audience == "admin" and user.is_staff)):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Notification not found")
    n.is_read = True
    db.commit()
    return Message(message="Marked as read")


@router.post("/read-all", response_model=Message)
def mark_all_read(user: CurrentUser, db: DbSession):
    db.execute(
        update(Notification).where(_scope(user), Notification.is_read.is_(False)).values(is_read=True)
        .execution_options(synchronize_session=False)
    )
    db.commit()
    return Message(message="All notifications marked as read")
