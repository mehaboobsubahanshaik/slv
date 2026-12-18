from datetime import date

from fastapi import APIRouter, File, HTTPException, Query, Request, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.deps import CurrentUser, DbSession, OptionalUser, limiter, require_phone
from app.core.utils import normalise_phone, now_utc, public_number
from app.models.catalogue import Brand, ServiceCategory
from app.models.enums import RepairStatus, ServiceMode
from app.models.repair import RepairRequest, RepairUpdate
from app.models.user import CustomerAddress, User
from app.schemas.common import Page, TrackIn
from app.schemas.repair import (
    EstimateResponseIn,
    RepairCreateIn,
    RepairOut,
    RepairTrackOut,
    RepairUpdateOut,
    UploadOut,
)
from app.services import notifications, settings_store, storage

router = APIRouter(prefix="/api/repairs", tags=["repairs"])

STATUS_LABELS = {
    RepairStatus.booking_received.value: "Booking received",
    RepairStatus.device_received.value: "Device received",
    RepairStatus.diagnosis_in_progress.value: "Diagnosis in progress",
    RepairStatus.estimate_shared.value: "Estimate shared",
    RepairStatus.customer_approval_pending.value: "Customer approval pending",
    RepairStatus.repair_in_progress.value: "Repair in progress",
    RepairStatus.repair_completed.value: "Repair completed",
    RepairStatus.ready_for_pickup.value: "Ready for pickup",
    RepairStatus.delivered.value: "Delivered",
    RepairStatus.cancelled.value: "Cancelled",
}


def find_repair(db: Session, key: str) -> RepairRequest | None:
    stmt = select(RepairRequest)
    stmt = stmt.where(RepairRequest.id == int(key)) if key.isdigit() else stmt.where(
        RepairRequest.ticket_number == key.upper()
    )
    return db.scalars(stmt).unique().first()


def visible_repair(repair: RepairRequest, staff: bool = False) -> RepairOut:
    out = RepairOut.model_validate(repair)
    if not staff:
        out.updates = [RepairUpdateOut.model_validate(u) for u in repair.updates if u.is_customer_visible]
    return out


def own_repair_or_404(db: Session, user: User, key: str) -> RepairRequest:
    repair = find_repair(db, key)
    if repair is None or (repair.user_id != user.id and not user.is_staff):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Repair request not found")
    return repair


@router.post("/photos", response_model=UploadOut, summary="Upload photos of the device problem (max 6, 5 MB each)")
def upload_repair_photos(user: CurrentUser, files: list[UploadFile] = File(...)):
    if len(files) > 6:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Upload at most 6 photos")
    return UploadOut(urls=[storage.save_image(f, "repairs") for f in files])


@router.post("", response_model=RepairOut, status_code=status.HTTP_201_CREATED, summary="Book a repair / service")
def create_repair(payload: RepairCreateIn, user: CurrentUser, db: DbSession):
    phone = require_phone(user)
    brand = db.get(Brand, payload.brand_id) if payload.brand_id else None
    brand_name = (brand.name if brand else (payload.brand_name or "")).strip()
    if not brand_name:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Select your mobile brand")

    category = None
    if payload.service_category_id:
        category = db.get(ServiceCategory, payload.service_category_id)
    elif payload.service_category_slug:
        category = db.scalars(
            select(ServiceCategory).where(ServiceCategory.slug == payload.service_category_slug.lower())
        ).first()
    if category is None or not category.is_active:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Select the type of repair")

    if payload.preferred_date and payload.preferred_date < date.today():
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Preferred date cannot be in the past")
    for url in payload.photos:
        if not storage.is_own_upload(url):
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Photos must be uploaded through /api/repairs/photos")

    address_snapshot = None
    if payload.service_mode == ServiceMode.pickup_drop.value:
        if not settings_store.get_setting(db, "services").get("pickup_drop_enabled"):
            raise HTTPException(status.HTTP_409_CONFLICT, "Pickup / drop-off is not available right now. Please choose store visit.")
        address = db.get(CustomerAddress, payload.address_id) if payload.address_id else None
        if address is None or address.user_id != user.id:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Choose a pickup address")
        address_snapshot = address.snapshot()

    ticket = None
    for _ in range(8):
        candidate = public_number("SLR")
        if db.scalar(select(RepairRequest.id).where(RepairRequest.ticket_number == candidate)) is None:
            ticket = candidate
            break
    if ticket is None:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, "Could not allocate a ticket number")

    repair = RepairRequest(
        ticket_number=ticket,
        user_id=user.id,
        brand_id=brand.id if brand else None,
        brand_name=brand_name,
        model=payload.model.strip(),
        service_category_id=category.id,
        issue_description=payload.issue_description.strip(),
        photos=payload.photos,
        preferred_date=payload.preferred_date,
        service_mode=payload.service_mode,
        address=address_snapshot,
        status=RepairStatus.booking_received.value,
        customer_name=user.name or user.email,
        customer_phone=phone,
    )
    repair.service_category = category
    repair.updates.append(
        RepairUpdate(status=RepairStatus.booking_received.value, note="Repair booking received", created_by=user.id)
    )
    db.add(repair)
    db.flush()
    notifications.notify_user(
        db, user, "repair_booked", f"Repair booking {ticket} received",
        f"{brand_name} {repair.model} — {category.name}. We will contact you on {phone}.",
        {"ticket_number": ticket},
    )
    notifications.notify_admins(
        db, "repair_new", f"New repair booking {ticket}",
        f"{brand_name} {repair.model} — {category.name} ({payload.service_mode.replace('_', ' ')})",
        {"repair_id": repair.id, "ticket_number": ticket},
    )
    db.commit()
    return visible_repair(repair)


@router.get("", response_model=Page[RepairOut], summary="My repair requests")
def list_repairs(user: CurrentUser, db: DbSession, page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=50)):
    total = db.scalar(select(func.count(RepairRequest.id)).where(RepairRequest.user_id == user.id)) or 0
    items = db.scalars(
        select(RepairRequest).where(RepairRequest.user_id == user.id).order_by(RepairRequest.id.desc())
        .offset((page - 1) * page_size).limit(page_size)
    ).unique().all()
    return Page[RepairOut](items=[visible_repair(r) for r in items], total=total, page=page, page_size=page_size)


@router.post("/track", response_model=RepairTrackOut,
             summary="Track a repair by ticket number (owner, or anyone who knows the booking's phone number)")
@limiter.limit("20/minute")
def track_repair(request: Request, payload: TrackIn, db: DbSession, user: OptionalUser):
    ticket_number, phone = payload.reference.strip(), payload.phone
    repair = find_repair(db, ticket_number) if ticket_number else None
    authorised = False
    if repair is not None:
        if user is not None and (repair.user_id == user.id or user.is_staff):
            authorised = True
        elif phone:
            try:
                authorised = normalise_phone(phone) == repair.customer_phone
            except ValueError:
                authorised = False
    if repair is None or not authorised:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Repair not found. Check the ticket number and mobile number.")
    return RepairTrackOut(
        ticket_number=repair.ticket_number,
        status=repair.status,
        brand_name=repair.brand_name,
        model=repair.model,
        service=repair.service_category.name if repair.service_category else None,
        estimate_amount=float(repair.estimate_amount) if repair.estimate_amount is not None else None,
        estimate_approved=repair.estimate_approved,
        estimated_completion=repair.estimated_completion,
        updates=[RepairUpdateOut.model_validate(u) for u in repair.updates if u.is_customer_visible],
        created_at=repair.created_at,
    )


@router.get("/{key}", response_model=RepairOut, summary="Repair detail by id or ticket number")
def get_repair(key: str, user: CurrentUser, db: DbSession):
    repair = own_repair_or_404(db, user, key)
    return visible_repair(repair, staff=user.is_staff)


@router.post("/{key}/estimate-response", response_model=RepairOut,
             summary="Approve or decline the shop's repair estimate")
def respond_to_estimate(key: str, payload: EstimateResponseIn, user: CurrentUser, db: DbSession):
    repair = own_repair_or_404(db, user, key)
    if repair.user_id != user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only the customer can respond to an estimate")
    if not repair.awaiting_customer_approval:
        raise HTTPException(status.HTTP_409_CONFLICT, "There is no estimate waiting for your approval")
    repair.estimate_approved = payload.approve
    repair.estimate_responded_at = now_utc()
    if payload.approve:
        repair.status = RepairStatus.repair_in_progress.value
        note = "Customer approved the estimate"
    else:
        repair.status = RepairStatus.ready_for_pickup.value
        note = "Customer declined the estimate — device ready to be collected"
    if payload.note:
        note += f": {payload.note}"
    repair.updates.append(RepairUpdate(status=repair.status, note=note, created_by=user.id))
    notifications.notify_admins(
        db, "repair_estimate_response",
        f"Estimate {'approved' if payload.approve else 'declined'} for {repair.ticket_number}",
        payload.note or "", {"repair_id": repair.id, "ticket_number": repair.ticket_number},
    )
    db.commit()
    return visible_repair(repair)


@router.post("/{key}/cancel", response_model=RepairOut)
def cancel_repair(key: str, user: CurrentUser, db: DbSession):
    repair = own_repair_or_404(db, user, key)
    if repair.user_id != user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Use the admin panel to cancel customer repairs")
    if not repair.can_cancel:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "This repair is already in progress. Please contact the shop to cancel it."
        )
    repair.status = RepairStatus.cancelled.value
    repair.updates.append(RepairUpdate(status=repair.status, note="Cancelled by customer", created_by=user.id))
    notifications.notify_admins(
        db, "repair_cancelled", f"Repair {repair.ticket_number} cancelled by customer", "",
        {"repair_id": repair.id, "ticket_number": repair.ticket_number},
    )
    db.commit()
    return visible_repair(repair)
