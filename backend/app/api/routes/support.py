"""Contact enquiries, feedback and recharge enquiries (no recharge is ever simulated)."""
from fastapi import APIRouter, HTTPException, Request, status

from app.core.deps import DbSession, OptionalUser, limiter
from app.models.enums import EnquiryType
from app.models.misc import Enquiry
from app.schemas.misc import EnquiryAck, EnquiryIn, FeedbackIn, RechargeEnquiryIn
from app.services import notifications, settings_store

router = APIRouter(prefix="/api", tags=["support"])


def _save(db, enquiry: Enquiry, title: str, summary: str) -> EnquiryAck:
    db.add(enquiry)
    db.flush()
    notifications.notify_admins(db, f"enquiry_{enquiry.type}", title, summary, {"enquiry_id": enquiry.id})
    db.commit()
    return EnquiryAck(id=enquiry.id, message="Thank you — the shop has received your message and will get back to you.")


@router.post("/enquiries", response_model=EnquiryAck, status_code=status.HTTP_201_CREATED, summary="Contact the shop")
@limiter.limit("6/minute")
def create_enquiry(request: Request, payload: EnquiryIn, db: DbSession, user: OptionalUser):
    enquiry = Enquiry(
        type=EnquiryType.contact.value, user_id=user.id if user else None, name=payload.name.strip(),
        phone=payload.phone, email=payload.email, subject=payload.subject, message=payload.message.strip(),
    )
    return _save(db, enquiry, f"New enquiry from {enquiry.name}", payload.subject or payload.message[:120])


@router.post("/feedback", response_model=EnquiryAck, status_code=status.HTTP_201_CREATED, summary="Customer feedback")
@limiter.limit("6/minute")
def create_feedback(request: Request, payload: FeedbackIn, db: DbSession, user: OptionalUser):
    enquiry = Enquiry(
        type=EnquiryType.feedback.value, user_id=user.id if user else None, name=payload.name.strip(),
        phone=payload.phone, email=payload.email, subject="Feedback", message=payload.message.strip(),
        data={"rating": payload.rating} if payload.rating else {},
    )
    return _save(db, enquiry, f"New feedback from {enquiry.name}", payload.message[:120])


@router.post("/recharge/enquiry", response_model=EnquiryAck, status_code=status.HTTP_201_CREATED,
             summary="Recharge enquiry — the shop completes the recharge offline; nothing is charged here")
@limiter.limit("6/minute")
def create_recharge_enquiry(request: Request, payload: RechargeEnquiryIn, db: DbSession, user: OptionalUser):
    if not settings_store.get_setting(db, "services").get("recharge_enquiry_enabled", True):
        raise HTTPException(status.HTTP_409_CONFLICT, "Recharge enquiries are not available right now")
    enquiry = Enquiry(
        type=EnquiryType.recharge.value, user_id=user.id if user else None, name=payload.name.strip(),
        phone=payload.phone, subject=f"Recharge enquiry — {payload.operator}",
        message=payload.note or "",
        data={
            "mobile_number": payload.mobile_number,
            "operator": payload.operator,
            "recharge_type": payload.recharge_type,
            "amount": payload.amount,
        },
    )
    ack = _save(
        db, enquiry, f"Recharge enquiry from {enquiry.name}",
        f"{payload.operator} {payload.recharge_type}"
        + (f" ₹{payload.amount:g}" if payload.amount else "") + f" for {payload.mobile_number}",
    )
    ack.message = "Recharge enquiry received. The shop will contact you to complete it — no payment has been taken."
    return ack
