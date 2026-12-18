from fastapi import APIRouter, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.api.routes.admin.products import (
    _guard_sellable,
    _new_variant,
    _single_default,
    admin_product_out,
    unique_slug,
)
from app.api.routes.devices import device_query, paginate
from app.core.deps import AdminUserDep, DbSession
from app.core.utils import now_utc
from app.models.catalogue import CatalogueSyncLog, Category, GlobalDevice
from app.models.enums import Department, DeviceStatus, ProductStatus
from app.models.product import Product, ProductSource
from app.schemas.catalogue import DeviceDetailOut, DeviceOut, DeviceReviewIn, SyncLogOut
from app.schemas.common import Page
from app.schemas.product import AdminProductOut, VariantIn
from app.services import audit, catalogue_sync, gsmarena

router = APIRouter(prefix="/api/admin/catalogue", tags=["admin: catalogue"])


class ProductFromDeviceIn(BaseModel):
    """Real shop data that only the admin can supply — nothing here is taken from the catalogue source."""

    category_id: int | None = None
    description: str = ""
    warranty: str | None = None
    status: str = Field(default="approved", pattern="^(approved|available|out_of_stock)$")
    variants: list[VariantIn] = []
    is_featured: bool = False
    is_new_arrival: bool = True


class SourceSearchResult(BaseModel):
    source_id: str
    name: str
    brand: str | None = None
    url: str | None = None
    already_imported: bool = False


class ImportIn(BaseModel):
    source_id: str = Field(min_length=1, max_length=40)


def _device_or_404(db, device_id: int) -> GlobalDevice:
    device = db.get(GlobalDevice, device_id)
    if device is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Device not found")
    return device


@router.get("/devices", response_model=Page[DeviceOut], summary="Discovered / approved / rejected catalogue devices")
def admin_list_devices(
    user: AdminUserDep,
    db: DbSession,
    status_filter: str | None = Query(None, alias="status"),
    q: str | None = None,
    brand: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
):
    statuses = [s.strip() for s in status_filter.split(",") if s.strip()] if status_filter else None
    stmt = device_query(statuses, q, brand)
    items, total = paginate(db, stmt, page, page_size, (GlobalDevice.first_seen_at.desc(), GlobalDevice.id.desc()))
    return Page[DeviceOut](items=[DeviceOut.model_validate(d) for d in items], total=total, page=page, page_size=page_size)


@router.get("/devices/{device_id}", response_model=DeviceDetailOut)
def admin_get_device(device_id: int, user: AdminUserDep, db: DbSession):
    return _device_or_404(db, device_id)


def _review(db, device: GlobalDevice, payload: DeviceReviewIn, new_status: str, user, request, action: str):
    device.status = new_status
    device.reviewed_by = user.id
    device.reviewed_at = now_utc()
    if payload.note is not None:
        device.review_note = payload.note
    if payload.india_available is not None:
        device.india_available = payload.india_available
    if payload.verified is not None:
        device.verified = payload.verified
    if payload.image_licensed is not None:
        device.image_licensed = payload.image_licensed
    audit.record(db, user, action, "global_device", device.id, {"name": device.name, "status": new_status}, request)
    db.commit()
    db.refresh(device)
    return device


@router.post("/devices/{device_id}/approve", response_model=DeviceDetailOut,
             summary="Approve as a catalogue entry (still NOT a product on sale)")
def admin_approve_device(device_id: int, payload: DeviceReviewIn, request: Request, user: AdminUserDep, db: DbSession):
    device = _device_or_404(db, device_id)
    if payload.verified is None:
        payload.verified = True  # approving is the admin's verification of the entry
    return _review(db, device, payload, DeviceStatus.approved.value, user, request, "device.approve")


@router.post("/devices/{device_id}/reject", response_model=DeviceDetailOut)
def admin_reject_device(device_id: int, payload: DeviceReviewIn, request: Request, user: AdminUserDep, db: DbSession):
    return _review(db, _device_or_404(db, device_id), payload, DeviceStatus.rejected.value, user, request, "device.reject")


@router.post("/devices/{device_id}/hold", response_model=DeviceDetailOut, summary="Mark as awaiting verification")
def admin_hold_device(device_id: int, payload: DeviceReviewIn, request: Request, user: AdminUserDep, db: DbSession):
    return _review(
        db, _device_or_404(db, device_id), payload, DeviceStatus.awaiting_verification.value, user, request, "device.hold"
    )


@router.post("/devices/{device_id}/create-product", response_model=AdminProductOut, status_code=status.HTTP_201_CREATED,
             summary="Create a shop product from an approved device (price and stock supplied by the admin)")
def admin_create_product_from_device(
    device_id: int, payload: ProductFromDeviceIn, request: Request, user: AdminUserDep, db: DbSession
):
    device = _device_or_404(db, device_id)
    if device.status != DeviceStatus.approved.value:
        raise HTTPException(status.HTTP_409_CONFLICT, "Approve the device before creating a product from it")
    existing = db.scalar(select(Product.id).where(Product.global_device_id == device.id, Product.archived_at.is_(None)))
    if existing is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Product #{existing} already exists for this device")
    category_id = payload.category_id
    if category_id is None:
        category_id = db.scalar(select(Category.id).where(Category.slug == "smartphones"))
    elif db.get(Category, category_id) is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Category not found")
    if payload.status != ProductStatus.approved.value and not payload.variants:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Add at least one variant with your price and stock")

    highlights = {k.replace("_", " ").title(): v for k, v in (device.highlights or {}).items() if v}
    product = Product(
        name=device.name,
        slug=unique_slug(db, Product, device.name),
        brand_id=device.brand_id,
        category_id=category_id,
        department=Department.mobiles.value,
        model=device.model_name,
        description=payload.description,
        specs=highlights,
        warranty=payload.warranty,
        status=payload.status,
        is_featured=payload.is_featured,
        is_new_arrival=payload.is_new_arrival,
        global_device_id=device.id,
    )
    db.add(product)
    db.flush()
    for variant_in in payload.variants:
        _new_variant(db, product, variant_in, user.id)
    _single_default(product)
    product.sources.append(
        ProductSource(
            source_type="catalogue_api", source_name=device.source, source_url=device.source_url,
            external_id=device.source_id, verified=device.verified, last_checked_at=device.last_synced_at,
        )
    )
    _guard_sellable(product)
    audit.record(db, user, "product.create_from_device", "product", product.id,
                 {"device_id": device.id, "name": product.name}, request)
    db.commit()
    db.refresh(product)
    return admin_product_out(db, product)


@router.post("/sync", response_model=SyncLogOut, summary="Run the catalogue sync now")
def admin_trigger_sync(request: Request, user: AdminUserDep, db: DbSession):
    entry = catalogue_sync.run_sync(db, trigger="manual", triggered_by=user.id)
    audit.record(db, user, "catalogue.sync", "catalogue_sync_log", entry.id, {"status": entry.status}, request)
    db.commit()
    return entry


@router.get("/logs", response_model=Page[SyncLogOut])
def admin_sync_logs(user: AdminUserDep, db: DbSession, page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100)):
    from sqlalchemy import func

    total = db.scalar(select(func.count(CatalogueSyncLog.id))) or 0
    items = db.scalars(
        select(CatalogueSyncLog).order_by(CatalogueSyncLog.id.desc()).offset((page - 1) * page_size).limit(page_size)
    ).all()
    return Page[SyncLogOut](items=[SyncLogOut.model_validate(i) for i in items], total=total, page=page, page_size=page_size)


@router.get("/source/search", response_model=list[SourceSearchResult],
            summary="Search the external catalogue source (uses API credits)")
def admin_source_search(user: AdminUserDep, db: DbSession, q: str = Query(..., min_length=2), brand: str | None = None):
    provider = gsmarena.get_provider()
    if not provider.is_configured():
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Catalogue source is not configured (GSMARENA_API_KEY)")
    try:
        results = provider.search(q, brand, limit=20)
    except gsmarena.ProviderError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"Catalogue source error: {exc}")
    known = set(
        db.scalars(
            select(GlobalDevice.source_id).where(
                GlobalDevice.source == provider.name, GlobalDevice.source_id.in_([r.source_id for r in results] or [""])
            )
        ).all()
    )
    return [
        SourceSearchResult(source_id=r.source_id, name=r.name, brand=r.brand, url=r.url,
                           already_imported=r.source_id in known)
        for r in results
    ]


@router.post("/source/import", response_model=DeviceDetailOut, status_code=status.HTTP_201_CREATED,
             summary="Import one device from the external source as a 'discovered' entry")
def admin_source_import(payload: ImportIn, request: Request, user: AdminUserDep, db: DbSession):
    provider = gsmarena.get_provider()
    if not provider.is_configured():
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Catalogue source is not configured (GSMARENA_API_KEY)")
    try:
        details = provider.fetch_details(payload.source_id)
        device, outcome = catalogue_sync.upsert_device(db, details, provider.name)
    except gsmarena.ProviderError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"Catalogue source error: {exc}")
    audit.record(db, user, "device.import", "global_device", device.id, {"name": device.name, "outcome": outcome}, request)
    db.commit()
    db.refresh(device)
    return device
