"""FastAPI dependencies: DB session, current user, role guards."""
from typing import Annotated

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from slowapi import Limiter
from slowapi.util import get_remote_address
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.core.security import decode_access_token
from app.models.enums import Role
from app.models.user import User

bearer_scheme = HTTPBearer(auto_error=False, description="JWT from /api/auth/verify")

limiter = Limiter(
    key_func=get_remote_address,
    default_limits=[settings.RATE_LIMIT_DEFAULT],
    enabled=settings.RATE_LIMIT_ENABLED,
)

DbSession = Annotated[Session, Depends(get_db)]


def _load_user(db: Session, creds: HTTPAuthorizationCredentials | None) -> User | None:
    if creds is None or not creds.credentials:
        return None
    claims = decode_access_token(creds.credentials)
    try:
        user_id = int(claims["sub"])
    except (KeyError, ValueError):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid authentication token")
    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Account not found or disabled")
    return user


def get_optional_user(
    db: DbSession, creds: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)]
) -> User | None:
    return _load_user(db, creds)


def get_current_user(
    db: DbSession, creds: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)]
) -> User:
    user = _load_user(db, creds)
    if user is None:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED, "Sign in required", headers={"WWW-Authenticate": "Bearer"}
        )
    return user


def require_staff(user: Annotated[User, Depends(get_current_user)]) -> User:
    if user.role not in (Role.staff.value, Role.admin.value):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Staff access required")
    return user


def require_admin(user: Annotated[User, Depends(get_current_user)]) -> User:
    if user.role != Role.admin.value:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin access required")
    return user


def require_phone(user: User) -> str:
    """Mobile number is mandatory before placing orders or booking repairs."""
    if not user.profile or not user.profile.phone:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Please add your mobile number to your profile before continuing",
        )
    return user.profile.phone


CurrentUser = Annotated[User, Depends(get_current_user)]
OptionalUser = Annotated[User | None, Depends(get_optional_user)]
StaffUser = Annotated[User, Depends(require_staff)]
AdminUserDep = Annotated[User, Depends(require_admin)]


def client_ip(request: Request) -> str | None:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()[:64]
    return request.client.host if request.client else None
