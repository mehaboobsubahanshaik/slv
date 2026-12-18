"""Public, read-only view of the approved global device catalogue (not products on sale)."""
from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.deps import DbSession
from app.models.catalogue import Brand, GlobalDevice
from app.models.enums import DeviceStatus
from app.schemas.catalogue import CompareRow, DeviceCompareOut, DeviceDetailOut, DeviceOut
from app.schemas.common import Page

router = APIRouter(prefix="/api/devices", tags=["devices"])


def device_query(statuses: list[str] | None, q: str | None, brand: str | None):
    stmt = select(GlobalDevice)
    if statuses:
        stmt = stmt.where(GlobalDevice.status.in_(statuses))
    if brand:
        b = brand.strip().lower()
        stmt = stmt.where(
            or_(
                GlobalDevice.brand_id.in_(select(Brand.id).where(Brand.slug == b)),
                func.lower(GlobalDevice.brand_name) == b,
            )
        )
    if q and q.strip():
        for term in q.strip().split()[:6]:
            like = f"%{term}%"
            stmt = stmt.where(or_(GlobalDevice.model_name.ilike(like), GlobalDevice.brand_name.ilike(like)))
    return stmt


def paginate(db: Session, stmt, page: int, page_size: int, order_by):
    total = db.scalar(select(func.count()).select_from(stmt.with_only_columns(GlobalDevice.id).subquery())) or 0
    items = db.scalars(stmt.order_by(*order_by).offset((page - 1) * page_size).limit(page_size)).unique().all()
    return items, total


def build_compare(devices: list[GlobalDevice]) -> list[CompareRow]:
    rows: list[CompareRow] = []
    seen: list[tuple[str, str]] = []
    for d in devices:
        for group, values in (d.specs or {}).items():
            if isinstance(values, dict):
                for label in values:
                    if (group, label) not in seen:
                        seen.append((group, label))
    for group, label in seen:
        values = []
        for d in devices:
            v = (d.specs or {}).get(group)
            v = v.get(label) if isinstance(v, dict) else None
            values.append(str(v) if v is not None else None)
        rows.append(CompareRow(group=group, label=label, values=values, differs=len(set(values)) > 1))
    return rows


@router.get("/latest", response_model=list[DeviceOut], summary="Most recently added approved catalogue devices")
def latest_devices(db: DbSession, limit: int = Query(12, ge=1, le=50), brand: str | None = None):
    stmt = device_query([DeviceStatus.approved.value], None, brand)
    return db.scalars(
        stmt.order_by(GlobalDevice.release_date.desc().nulls_last(), GlobalDevice.first_seen_at.desc()).limit(limit)
    ).unique().all()


@router.get("/search", response_model=Page[DeviceOut], summary="Search the historical device catalogue")
def search_devices(
    db: DbSession,
    q: str | None = Query(None, max_length=100),
    brand: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(24, ge=1, le=60),
):
    stmt = device_query([DeviceStatus.approved.value], q, brand)
    items, total = paginate(
        db, stmt, page, page_size,
        (GlobalDevice.release_date.desc().nulls_last(), GlobalDevice.id.desc()),
    )
    return Page[DeviceOut](items=[DeviceOut.model_validate(d) for d in items], total=total, page=page, page_size=page_size)


@router.get("/compare", response_model=DeviceCompareOut, summary="Compare 2–3 catalogue devices by specification")
def compare_devices(db: DbSession, ids: str = Query(..., description="Comma-separated device ids")):
    try:
        id_list = [int(x) for x in ids.split(",") if x.strip()][:3]
    except ValueError:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "ids must be numbers")
    if len(id_list) < 2:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Choose at least two devices to compare")
    found = {
        d.id: d
        for d in db.scalars(
            select(GlobalDevice).where(
                GlobalDevice.id.in_(id_list), GlobalDevice.status == DeviceStatus.approved.value
            )
        ).unique().all()
    }
    if len(found) != len(set(id_list)):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "One or more devices were not found")
    devices = [found[i] for i in id_list]
    return DeviceCompareOut(devices=[DeviceOut.model_validate(d) for d in devices], rows=build_compare(devices))


@router.get("/{device_id}", response_model=DeviceDetailOut)
def get_device(device_id: int, db: DbSession):
    device = db.get(GlobalDevice, device_id)
    if device is None or device.status != DeviceStatus.approved.value:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Device not found")
    return device
