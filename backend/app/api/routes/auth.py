from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.deps import CurrentUser, DbSession, limiter
from app.core.security import create_access_token, verify_google_id_token
from app.core.utils import now_utc
from app.models.enums import Role
from app.models.user import AdminUser, CustomerAddress, CustomerProfile, User
from app.schemas.auth import AuthOut, DevLoginIn, GoogleVerifyIn, MeOut, ProfileOut, UserOut

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _upsert_user(
    db: Session, email: str, name: str | None, picture: str | None, google_sub: str | None
) -> User:
    email = email.strip().lower()
    user = None
    if google_sub:
        user = db.scalars(select(User).where(User.google_sub == google_sub)).first()
    if user is None:
        user = db.scalars(select(User).where(func.lower(User.email) == email)).first()
    if user is None:
        user = User(
            email=email, name=name or email.split("@")[0], picture_url=picture, google_sub=google_sub,
            role=Role.customer.value, is_active=True,
        )
        user.profile = CustomerProfile()
        db.add(user)
    else:
        if google_sub and not user.google_sub:
            user.google_sub = google_sub
        if name and (not user.name or google_sub):
            user.name = user.name or name
        if picture:
            user.picture_url = picture
        if user.profile is None:
            user.profile = CustomerProfile()
    if user.is_active is False:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "This account has been disabled")

    # Emails listed in ADMIN_EMAILS are promoted to admin when they sign in.
    if email in settings.admin_emails and user.role != Role.admin.value:
        user.role = Role.admin.value
    user.last_login_at = now_utc()
    db.flush()
    if user.role in (Role.admin.value, Role.staff.value):
        exists = db.scalar(select(AdminUser.id).where(AdminUser.user_id == user.id))
        if not exists:
            db.add(AdminUser(user_id=user.id, role=user.role))
    db.commit()
    return user


def _auth_response(user: User) -> AuthOut:
    return AuthOut(
        access_token=create_access_token(user.id, user.role),
        expires_in=settings.JWT_EXPIRE_DAYS * 86400,
        user=UserOut.model_validate(user),
    )


@router.post("/verify", response_model=AuthOut, summary="Exchange a Google ID token for an SLV session token")
@limiter.limit("20/minute")
def verify(request: Request, payload: GoogleVerifyIn, db: DbSession):
    claims = verify_google_id_token(payload.id_token)
    user = _upsert_user(db, claims["email"], claims.get("name"), claims.get("picture"), claims.get("sub"))
    return _auth_response(user)


@router.post(
    "/dev-login",
    response_model=AuthOut,
    summary="Development-only passwordless login (disabled unless ALLOW_DEV_LOGIN=true and not production)",
)
@limiter.limit("20/minute")
def dev_login(request: Request, payload: DevLoginIn, db: DbSession):
    if not settings.dev_login_enabled:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not found")
    user = _upsert_user(db, str(payload.email), payload.name, None, None)
    return _auth_response(user)


@router.get("/me", response_model=MeOut)
def me(user: CurrentUser, db: DbSession):
    count = db.scalar(select(func.count(CustomerAddress.id)).where(CustomerAddress.user_id == user.id)) or 0
    return MeOut(
        user=UserOut.model_validate(user),
        profile=ProfileOut.model_validate(user.profile) if user.profile else None,
        profile_complete=user.profile_complete,
        addresses_count=count,
    )
