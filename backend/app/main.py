"""SLV backend — FastAPI application entry point.

Run locally:  uvicorn app.main:app --reload --port 8000
Docs:         http://localhost:8000/docs
"""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from sqlalchemy.exc import IntegrityError, OperationalError

from app.api.routes import (
    auth,
    cart,
    cron,
    customers,
    devices,
    notifications,
    orders,
    payments,
    products,
    repairs,
    store,
    support,
    wishlist,
)
from app.api.routes.admin import catalogue as admin_catalogue
from app.api.routes.admin import dashboard as admin_dashboard
from app.api.routes.admin import marketing as admin_marketing
from app.api.routes.admin import orders as admin_orders
from app.api.routes.admin import products as admin_products
from app.api.routes.admin import repairs as admin_repairs
from app.api.routes.admin import system as admin_system
from app.core.config import settings
from app.core.deps import limiter
from app.services import storage

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("slv")

scheduler = None


def _start_scheduler():
    """Daily catalogue sync + clean-up of unpaid online orders (in-process APScheduler)."""
    from apscheduler.schedulers.background import BackgroundScheduler
    from apscheduler.triggers.cron import CronTrigger
    from apscheduler.triggers.interval import IntervalTrigger

    from app.core.db import SessionLocal
    from app.services import catalogue_sync
    from app.services import orders as order_service

    def expire_orders_job():
        db = SessionLocal()
        try:
            count = order_service.expire_pending_orders(db)
            if count:
                log.info("expired %s unpaid order(s)", count)
        except Exception:
            db.rollback()
            log.exception("expire-orders job failed")
        finally:
            db.close()

    sched = BackgroundScheduler(timezone="UTC")
    if settings.CATALOGUE_SYNC_ENABLED:
        sched.add_job(
            catalogue_sync.run_scheduled_sync,
            CronTrigger(hour=settings.CATALOGUE_SYNC_HOUR_UTC, minute=0),
            id="catalogue-sync", max_instances=1, coalesce=True,
        )
    sched.add_job(expire_orders_job, IntervalTrigger(minutes=10), id="expire-orders", max_instances=1, coalesce=True)
    sched.start()
    return sched


@asynccontextmanager
async def lifespan(app: FastAPI):
    global scheduler
    if settings.SCHEDULER_ENABLED:
        try:
            scheduler = _start_scheduler()
            log.info("background scheduler started")
        except Exception:
            log.exception("could not start the background scheduler")
    if settings.dev_login_enabled:
        log.warning("ALLOW_DEV_LOGIN is on — passwordless dev login is enabled. Never use this in production.")
    yield
    if scheduler is not None:
        scheduler.shutdown(wait=False)


app = FastAPI(
    title="SLV and pro by Ramana — API",
    description=(
        "Backend for the Sri Lakshmi Venkateshwara Mobile Services Centre storefront: catalogue, cart, "
        "orders, payments, delivery quotes, repairs and administration."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.state.limiter = limiter


@app.exception_handler(RateLimitExceeded)
async def rate_limit_handler(request: Request, exc: RateLimitExceeded):
    return JSONResponse(status_code=429, content={"detail": "Too many requests — please slow down and try again."})


@app.exception_handler(IntegrityError)
async def integrity_handler(request: Request, exc: IntegrityError):
    log.warning("integrity error on %s %s: %s", request.method, request.url.path, str(exc.orig)[:300])
    return JSONResponse(status_code=409, content={"detail": "This change conflicts with existing data."})


@app.exception_handler(OperationalError)
async def db_unavailable_handler(request: Request, exc: OperationalError):
    log.error("database error on %s %s: %s", request.method, request.url.path, str(exc.orig)[:300])
    return JSONResponse(status_code=503, content={"detail": "The service is temporarily unavailable. Please try again."})


@app.exception_handler(Exception)
async def unhandled_handler(request: Request, exc: Exception):
    log.exception("unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Something went wrong on our side. Please try again."})


app.add_middleware(SlowAPIMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Idempotency-Key"],
    max_age=600,
)

for module in (
    store, auth, customers, products, devices, cart, wishlist, orders, payments, repairs,
    notifications, support, cron,
    admin_dashboard, admin_products, admin_orders, admin_repairs, admin_catalogue, admin_marketing, admin_system,
):
    app.include_router(module.router)

# Local image storage (development). With CLOUDINARY_URL set, uploads go to Cloudinary instead.
storage.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(storage.UPLOAD_DIR)), name="uploads")


@app.get("/", include_in_schema=False)
def root():
    return {"service": "SLV backend", "docs": "/docs", "health": "/api/health"}
