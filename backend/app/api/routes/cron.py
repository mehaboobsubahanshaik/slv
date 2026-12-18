"""Endpoints for an external scheduler (e.g. Vercel Cron / Render Cron), protected by CRON_SECRET."""
import hmac

from fastapi import APIRouter, Header, HTTPException, status

from app.core.config import settings
from app.core.deps import DbSession
from app.schemas.catalogue import SyncLogOut
from app.services import catalogue_sync
from app.services import orders as order_service

router = APIRouter(prefix="/api/cron", tags=["cron"])


def _check(authorization: str | None, x_cron_secret: str | None) -> None:
    if not settings.CRON_SECRET:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "CRON_SECRET is not configured")
    supplied = x_cron_secret or ""
    if authorization and authorization.lower().startswith("bearer "):
        supplied = authorization[7:].strip()
    if not supplied or not hmac.compare_digest(supplied, settings.CRON_SECRET):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid cron secret")


@router.get("/catalogue-sync", response_model=SyncLogOut, include_in_schema=False)  # Vercel Cron calls with GET
@router.post("/catalogue-sync", response_model=SyncLogOut,
             summary="Run the device-catalogue sync (send Authorization: Bearer <CRON_SECRET>)")
def cron_catalogue_sync(
    db: DbSession,
    authorization: str | None = Header(default=None),
    x_cron_secret: str | None = Header(default=None),
):
    _check(authorization, x_cron_secret)
    return catalogue_sync.run_sync(db, trigger="cron")


@router.get("/expire-orders", include_in_schema=False)
@router.post("/expire-orders", summary="Cancel unpaid online orders past the payment window")
def cron_expire_orders(
    db: DbSession,
    authorization: str | None = Header(default=None),
    x_cron_secret: str | None = Header(default=None),
):
    _check(authorization, x_cron_secret)
    return {"expired": order_service.expire_pending_orders(db)}
