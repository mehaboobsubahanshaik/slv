from fastapi import APIRouter, HTTPException, Query, Request, status
from sqlalchemy import func, or_, select

from app.core.config import settings
from app.core.deps import AdminUserDep, DbSession, StaffUser
from app.core.utils import normalise_phone
from app.models.enums import Role
from app.models.misc import AuditLog, Enquiry
from app.models.order import Order
from app.models.user import AdminUser, CustomerProfile, User
from app.schemas.common import Page
from app.schemas.misc import (
    AdminUserOut,
    AuditLogOut,
    DemoPurgeOut,
    EnquiryOut,
    EnquiryUpdateIn,
    RoleUpdateIn,
    SettingsOut,
    SettingsUpdateIn,
)
from app.services import audit, settings_store, storage
from app.services import delivery as delivery_service
from app.services import payments as gateway

router = APIRouter(prefix="/api/admin", tags=["admin: system"])


# ------------------------------------------------------------------ users / customers
def _user_rows(db, stmt, page: int, page_size: int) -> tuple[list[AdminUserOut], int]:
    total = db.scalar(select(func.count()).select_from(stmt.with_only_columns(User.id).subquery())) or 0
    users = db.scalars(stmt.order_by(User.id.desc()).offset((page - 1) * page_size).limit(page_size)).unique().all()
    ids = [u.id for u in users]
    counts = dict(
        db.execute(select(Order.user_id, func.count(Order.id)).where(Order.user_id.in_(ids or [0])).group_by(Order.user_id)).all()
    )
    staff = {a.user_id: a for a in db.scalars(select(AdminUser).where(AdminUser.user_id.in_(ids or [0]))).unique().all()}
    out = [
        AdminUserOut(
            id=u.id, email=u.email, name=u.name, role=u.role, phone=u.phone, is_active=u.is_active,
            designation=staff[u.id].designation if u.id in staff else None,
            is_technician=bool(u.id in staff and staff[u.id].is_technician),
            orders_count=counts.get(u.id, 0), created_at=u.created_at, last_login_at=u.last_login_at,
        )
        for u in users
    ]
    return out, total


def _search(stmt, q: str | None):
    if q and q.strip():
        like = f"%{q.strip()}%"
        stmt = stmt.outerjoin(CustomerProfile, CustomerProfile.user_id == User.id).where(
            or_(User.email.ilike(like), User.name.ilike(like), CustomerProfile.phone.ilike(like))
        )
    return stmt


@router.get("/customers", response_model=Page[AdminUserOut])
def admin_list_customers(
    user: StaffUser, db: DbSession, q: str | None = None,
    page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100),
):
    stmt = _search(select(User).where(User.role == Role.customer.value), q)
    items, total = _user_rows(db, stmt, page, page_size)
    return Page[AdminUserOut](items=items, total=total, page=page, page_size=page_size)


@router.get("/users", response_model=Page[AdminUserOut], summary="All accounts, filterable by role")
def admin_list_users(
    user: AdminUserDep, db: DbSession, role: str | None = Query(None, pattern="^(customer|staff|admin)$"),
    q: str | None = None, page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100),
):
    stmt = select(User)
    if role:
        stmt = stmt.where(User.role == role)
    items, total = _user_rows(db, _search(stmt, q), page, page_size)
    return Page[AdminUserOut](items=items, total=total, page=page, page_size=page_size)


@router.put("/users/{user_id}/role", response_model=AdminUserOut, summary="Grant or revoke staff / admin access")
def admin_set_role(user_id: int, payload: RoleUpdateIn, request: Request, user: AdminUserDep, db: DbSession):
    target = db.get(User, user_id)
    if target is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    if target.id == user.id and (payload.role != Role.admin.value or payload.is_active is False):
        raise HTTPException(status.HTTP_409_CONFLICT, "You cannot remove your own admin access")
    before = target.role
    target.role = payload.role
    if payload.is_active is not None:
        target.is_active = payload.is_active
    record = db.scalars(select(AdminUser).where(AdminUser.user_id == target.id)).unique().first()
    if payload.role in (Role.staff.value, Role.admin.value):
        if record is None:
            record = AdminUser(user_id=target.id, role=payload.role, granted_by=user.id)
            db.add(record)
        record.role = payload.role
        record.designation = payload.designation
        record.is_technician = payload.is_technician
    elif record is not None:
        db.delete(record)
        record = None
    audit.record(db, user, "user.role", "user", target.id, {"email": target.email, "from": before, "to": payload.role}, request)
    db.commit()
    return AdminUserOut(
        id=target.id, email=target.email, name=target.name, role=target.role, phone=target.phone,
        is_active=target.is_active, designation=record.designation if record else None,
        is_technician=bool(record and record.is_technician), created_at=target.created_at,
        last_login_at=target.last_login_at,
    )


# ------------------------------------------------------------------ enquiries
@router.get("/enquiries", response_model=Page[EnquiryOut])
def admin_list_enquiries(
    user: StaffUser, db: DbSession, type_filter: str | None = Query(None, alias="type"),
    status_filter: str | None = Query(None, alias="status"),
    page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100),
):
    stmt = select(Enquiry)
    if type_filter:
        stmt = stmt.where(Enquiry.type == type_filter)
    if status_filter:
        stmt = stmt.where(Enquiry.status == status_filter)
    total = db.scalar(select(func.count()).select_from(stmt.with_only_columns(Enquiry.id).subquery())) or 0
    items = db.scalars(stmt.order_by(Enquiry.id.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    return Page[EnquiryOut](items=[EnquiryOut.model_validate(e) for e in items], total=total, page=page, page_size=page_size)


@router.put("/enquiries/{enquiry_id}", response_model=EnquiryOut)
def admin_update_enquiry(enquiry_id: int, payload: EnquiryUpdateIn, request: Request, user: StaffUser, db: DbSession):
    enquiry = db.get(Enquiry, enquiry_id)
    if enquiry is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Enquiry not found")
    if payload.status is not None:
        enquiry.status = payload.status
    if payload.staff_note is not None:
        enquiry.staff_note = payload.staff_note
    enquiry.handled_by = user.id
    audit.record(db, user, "enquiry.update", "enquiry", enquiry.id, {"status": enquiry.status}, request)
    db.commit()
    return enquiry


# ------------------------------------------------------------------ settings
def _integrations() -> dict:
    """Which integrations are configured — booleans only, never the secrets themselves."""
    provider = delivery_service.get_provider()
    return {
        "google_login": bool(settings.GOOGLE_CLIENT_ID),
        "dev_login": settings.dev_login_enabled,
        "razorpay": gateway.is_configured(),
        "razorpay_webhook": bool(settings.RAZORPAY_WEBHOOK_SECRET),
        "delivery_provider": provider.name,
        "delivery_provider_ready": provider.ready(),
        "delivery_provider_is_dev_fallback": provider.name == "osrm",
        "catalogue_source": bool(settings.GSMARENA_API_KEY),
        "catalogue_sync_enabled": settings.CATALOGUE_SYNC_ENABLED,
        "cron_secret": bool(settings.CRON_SECRET),
        "cloudinary": storage.cloudinary_enabled(),
        "smtp": settings.smtp_configured,
    }


def _settings_out(db) -> SettingsOut:
    return SettingsOut(**settings_store.get_all(db), integrations=_integrations())


def _validate_delivery(cfg: dict) -> dict:
    slabs = cfg.get("slabs")
    if slabs is not None:
        if not isinstance(slabs, list) or not slabs:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Add at least one delivery slab")
        cleaned, last = [], 0.0
        for slab in sorted(slabs, key=lambda s: float(s.get("up_to_km", 0))):
            try:
                km, charge = float(slab["up_to_km"]), float(slab["charge"])
            except (KeyError, TypeError, ValueError):
                raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Each slab needs up_to_km and charge")
            if km <= last or charge < 0:
                raise HTTPException(
                    status.HTTP_422_UNPROCESSABLE_CONTENT, "Slab distances must increase and charges cannot be negative"
                )
            cleaned.append({"up_to_km": km, "charge": charge})
            last = km
        cfg["slabs"] = cleaned
    beyond = cfg.get("beyond_last_slab")
    if beyond is not None:
        mode = beyond.get("mode")
        if mode not in ("manual", "fixed"):
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "beyond_last_slab.mode must be 'manual' or 'fixed'")
        if mode == "fixed":
            try:
                if float(beyond.get("charge")) < 0:
                    raise ValueError
            except (TypeError, ValueError):
                raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "A fixed charge is required beyond the last slab")
    return cfg


def _validate_store_info(info: dict) -> dict:
    if "phones" in info:
        try:
            info["phones"] = [normalise_phone(p) for p in (info["phones"] or [])]
        except ValueError as exc:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc))
        if not info["phones"]:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "At least one contact number is required")
    if info.get("whatsapp"):
        try:
            info["whatsapp"] = normalise_phone(info["whatsapp"])
        except ValueError as exc:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"WhatsApp number: {exc}")
    for key in ("business_name", "brand_name", "address"):
        if key in info and not str(info[key] or "").strip():
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"{key.replace('_', ' ')} cannot be empty")
    return info


def _validate_origin(origin: dict) -> dict:
    lat, lng = origin.get("lat"), origin.get("lng")
    if (lat is None) != (lng is None):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Provide both latitude and longitude")
    if lat is not None:
        try:
            lat, lng = float(lat), float(lng)
        except (TypeError, ValueError):
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Coordinates must be numbers")
        if not (-90 <= lat <= 90 and -180 <= lng <= 180):
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Coordinates are out of range")
        origin["lat"], origin["lng"] = lat, lng
        # Coordinates typed in by the admin are the shop's own statement of where it is.
        origin.setdefault("source", "admin")
        origin.setdefault("origin_verified", True)
    else:
        origin["origin_verified"] = False  # cleared: re-geocoded (unverified) on the next quote
    return origin


@router.get("/settings", response_model=SettingsOut)
def admin_get_settings(user: AdminUserDep, db: DbSession):
    return _settings_out(db)


@router.put("/settings", response_model=SettingsOut,
            summary="Update business settings (delivery slabs, policies, COD toggle, shop origin, FAQs …)")
def admin_update_settings(payload: SettingsUpdateIn, request: Request, user: AdminUserDep, db: DbSession):
    data = {
        key: getattr(payload, key)
        for key in settings_store.SETTING_KEYS
        if key in payload.model_fields_set and getattr(payload, key) is not None
    }
    validators = {"delivery": _validate_delivery, "store_info": _validate_store_info, "origin": _validate_origin}
    for key, value in data.items():
        if key in validators:
            value = validators[key](dict(value))
        if key == "faqs":
            settings_store.set_setting(db, key, value, user.id)
        else:
            settings_store.merge_setting(db, key, value, user.id)
    audit.record(db, user, "settings.update", "store_settings", None, {"keys": sorted(data)}, request)
    db.commit()
    return _settings_out(db)


@router.post("/settings/origin/geocode", response_model=SettingsOut,
             summary="Re-geocode the shop address with the active maps provider (stays unverified until confirmed)")
def admin_geocode_origin(request: Request, user: AdminUserDep, db: DbSession):
    provider = delivery_service.get_provider()
    if not provider.ready():
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "No maps provider is configured")
    try:
        delivery_service.resolve_origin(db, provider, force=True)
    except delivery_service.DeliveryError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(exc))
    audit.record(db, user, "settings.origin.geocode", "store_settings", "origin", {}, request)
    db.commit()
    return _settings_out(db)


# ------------------------------------------------------------------ audit / demo data
@router.get("/audit-logs", response_model=Page[AuditLogOut])
def admin_audit_logs(
    user: AdminUserDep, db: DbSession, action: str | None = None, entity_type: str | None = None,
    entity_id: str | None = None, page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=200),
):
    stmt = select(AuditLog)
    if action:
        stmt = stmt.where(AuditLog.action.ilike(f"{action}%"))
    if entity_type:
        stmt = stmt.where(AuditLog.entity_type == entity_type)
    if entity_id:
        stmt = stmt.where(AuditLog.entity_id == entity_id)
    total = db.scalar(select(func.count()).select_from(stmt.with_only_columns(AuditLog.id).subquery())) or 0
    items = db.scalars(stmt.order_by(AuditLog.id.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    return Page[AuditLogOut](items=[AuditLogOut.model_validate(a) for a in items], total=total, page=page, page_size=page_size)


@router.delete("/demo-data", response_model=DemoPurgeOut, summary="Remove every demo product, combo and coupon")
def admin_purge_demo_data(request: Request, user: AdminUserDep, db: DbSession):
    from app.seed_demo import purge_demo

    result = purge_demo(db)
    audit.record(db, user, "demo.purge", "demo_data", None, result, request)
    db.commit()
    return DemoPurgeOut(**result, message="Demo data removed. The storefront now shows only real shop products.")
