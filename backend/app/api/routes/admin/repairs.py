from fastapi import APIRouter, HTTPException, Query, Request, status
from sqlalchemy import func, or_, select

from app.api.routes.repairs import STATUS_LABELS, find_repair, visible_repair
from app.core.deps import DbSession, StaffUser
from app.core.utils import money
from app.models.enums import REPAIR_CLOSED_STATUSES, RepairStatus
from app.models.repair import RepairRequest, RepairUpdate
from app.models.user import AdminUser, User
from app.schemas.common import Page
from app.schemas.misc import AdminUserOut
from app.schemas.repair import AdminRepairUpdateIn, RepairOut
from app.services import audit, notifications

router = APIRouter(prefix="/api/admin", tags=["admin: repairs"])


@router.get("/repairs", response_model=Page[RepairOut])
def admin_list_repairs(
    user: StaffUser,
    db: DbSession,
    status_filter: str | None = Query(None, alias="status", description="Comma-separated statuses, or 'open'"),
    q: str | None = Query(None, description="Ticket number, customer, phone, brand or model"),
    technician_id: int | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
):
    stmt = select(RepairRequest)
    if status_filter == "open":
        stmt = stmt.where(RepairRequest.status.not_in(REPAIR_CLOSED_STATUSES))
    elif status_filter:
        stmt = stmt.where(RepairRequest.status.in_([s.strip() for s in status_filter.split(",") if s.strip()]))
    if technician_id is not None:
        stmt = stmt.where(RepairRequest.technician_id == technician_id)
    if q and q.strip():
        like = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                RepairRequest.ticket_number.ilike(like), RepairRequest.customer_name.ilike(like),
                RepairRequest.customer_phone.ilike(like), RepairRequest.brand_name.ilike(like),
                RepairRequest.model.ilike(like),
            )
        )
    total = db.scalar(select(func.count()).select_from(stmt.with_only_columns(RepairRequest.id).subquery())) or 0
    items = db.scalars(
        stmt.order_by(RepairRequest.id.desc()).offset((page - 1) * page_size).limit(page_size)
    ).unique().all()
    return Page[RepairOut](
        items=[visible_repair(r, staff=True) for r in items], total=total, page=page, page_size=page_size
    )


@router.get("/repairs/{key}", response_model=RepairOut)
def admin_get_repair(key: str, user: StaffUser, db: DbSession):
    repair = find_repair(db, key)
    if repair is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Repair request not found")
    return visible_repair(repair, staff=True)


@router.put("/repairs/{key}", response_model=RepairOut,
            summary="Update status, technician, diagnosis, estimate, completion date or final charge")
def admin_update_repair(key: str, payload: AdminRepairUpdateIn, request: Request, user: StaffUser, db: DbSession):
    repair = find_repair(db, key)
    if repair is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Repair request not found")
    data = payload.model_dump(exclude_unset=True)
    new_status = data.get("status")
    if new_status and new_status not in STATUS_LABELS:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"Status must be one of: {', '.join(STATUS_LABELS)}")

    if "technician_id" in data:
        if data["technician_id"] is None:
            repair.technician_id = None
            repair.technician_name = data.get("technician_name")
        else:
            tech = db.get(User, data["technician_id"])
            if tech is None or not tech.is_staff:
                raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Technician must be a staff member")
            repair.technician_id = tech.id
            repair.technician_name = data.get("technician_name") or tech.name
    elif "technician_name" in data:
        repair.technician_name = data["technician_name"]

    if data.get("diagnosis") is not None:
        repair.diagnosis = data["diagnosis"]
    if "estimated_completion" in data:
        repair.estimated_completion = data["estimated_completion"]
    if data.get("final_charge") is not None:
        repair.final_charge = money(data["final_charge"])

    estimate_shared = False
    if data.get("estimate_amount") is not None:
        repair.estimate_amount = money(data["estimate_amount"])
        repair.estimate_note = data.get("estimate_note", repair.estimate_note)
        repair.estimate_approved = None  # a new estimate always needs a fresh customer decision
        repair.estimate_responded_at = None
        estimate_shared = True
        if not new_status:
            new_status = RepairStatus.estimate_shared.value
    elif data.get("estimate_note") is not None:
        repair.estimate_note = data["estimate_note"]

    if new_status == RepairStatus.repair_in_progress.value and repair.estimate_amount is not None \
            and repair.estimate_approved is not True:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "The customer has not approved the estimate yet"
        )

    status_changed = bool(new_status and new_status != repair.status)
    if status_changed:
        repair.status = new_status
    note = data.get("note")
    if status_changed or note:
        repair.updates.append(
            RepairUpdate(
                status=repair.status, note=note or STATUS_LABELS[repair.status],
                is_customer_visible=payload.note_visible_to_customer, created_by=user.id,
            )
        )
    audit.record(db, user, "repair.update", "repair", repair.id,
                 {"ticket_number": repair.ticket_number, **{k: str(v) for k, v in data.items()}}, request)

    customer = db.get(User, repair.user_id)
    if estimate_shared:
        notifications.notify_user(
            db, customer, "repair_estimate", f"Estimate for repair {repair.ticket_number}",
            f"Estimated charge: ₹{repair.estimate_amount:.2f}. This is an estimate — please approve or decline it "
            "from My Repairs." + (f" Note: {repair.estimate_note}" if repair.estimate_note else ""),
            {"ticket_number": repair.ticket_number},
        )
    elif status_changed:
        notifications.notify_user(
            db, customer, "repair_status", f"Repair {repair.ticket_number}: {STATUS_LABELS[repair.status]}",
            (note if (note and payload.note_visible_to_customer) else STATUS_LABELS[repair.status]),
            {"ticket_number": repair.ticket_number, "status": repair.status},
        )
    db.commit()
    db.refresh(repair)
    return visible_repair(repair, staff=True)


@router.get("/technicians", response_model=list[AdminUserOut], summary="Staff who can be assigned to repairs")
def admin_list_technicians(user: StaffUser, db: DbSession):
    rows = db.execute(
        select(User, AdminUser).join(AdminUser, AdminUser.user_id == User.id, isouter=True)
        .where(User.role.in_(["staff", "admin"]), User.is_active.is_(True)).order_by(User.name)
    ).unique().all()
    return [
        AdminUserOut(
            id=u.id, email=u.email, name=u.name, role=u.role, phone=u.phone, is_active=u.is_active,
            designation=a.designation if a else None, is_technician=bool(a and a.is_technician),
            created_at=u.created_at, last_login_at=u.last_login_at,
        )
        for u, a in rows
    ]
