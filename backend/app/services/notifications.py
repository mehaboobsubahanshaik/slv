"""In-app notifications (+ e-mail when SMTP is configured; otherwise the message is only logged)."""
import logging
import smtplib
import threading
from email.message import EmailMessage

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.misc import Notification
from app.models.user import User

log = logging.getLogger("slv.notifications")


def _send_email(to: str, subject: str, body: str) -> None:
    if not settings.smtp_configured:
        log.info("email not sent (SMTP not configured): to=%s subject=%s", to, subject)
        return

    def _worker() -> None:
        try:
            msg = EmailMessage()
            msg["From"] = settings.SMTP_FROM
            msg["To"] = to
            msg["Subject"] = subject
            msg.set_content(body)
            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as smtp:
                smtp.starttls()
                if settings.SMTP_USER:
                    smtp.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
                smtp.send_message(msg)
        except Exception:  # never break the request because e-mail failed
            log.exception("failed to send e-mail to %s", to)

    threading.Thread(target=_worker, daemon=True).start()


def notify_user(
    db: Session,
    user: User | None,
    type_: str,
    title: str,
    body: str = "",
    data: dict | None = None,
    email: bool = True,
) -> None:
    if user is None:
        return
    db.add(Notification(user_id=user.id, audience="user", type=type_, title=title, body=body, data=data or {}))
    if email and user.email:
        _send_email(user.email, f"SLV — {title}", body or title)


def notify_admins(db: Session, type_: str, title: str, body: str = "", data: dict | None = None) -> None:
    db.add(Notification(user_id=None, audience="admin", type=type_, title=title, body=body, data=data or {}))


def notify_marketing(db: Session, title: str, body: str) -> int:
    """Promotional notification — only to customers who opted in."""
    from app.models.user import CustomerProfile

    users = (
        db.query(User)
        .join(CustomerProfile, CustomerProfile.user_id == User.id)
        .filter(CustomerProfile.marketing_consent.is_(True), User.is_active.is_(True))
        .all()
    )
    for user in users:
        notify_user(db, user, "offer", title, body)
    return len(users)
