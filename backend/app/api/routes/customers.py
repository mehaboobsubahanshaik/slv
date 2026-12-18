from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select, update

from app.core.deps import CurrentUser, DbSession
from app.models.user import CustomerAddress, CustomerProfile
from app.schemas.auth import AddressIn, AddressOut, MeOut, ProfileOut, ProfileUpdateIn, UserOut
from app.schemas.common import Message

router = APIRouter(prefix="/api/customers", tags=["customers"])


@router.get("/profile", response_model=MeOut)
def get_profile(user: CurrentUser, db: DbSession):
    return MeOut(
        user=UserOut.model_validate(user),
        profile=ProfileOut.model_validate(user.profile) if user.profile else None,
        profile_complete=user.profile_complete,
        addresses_count=len(user.addresses),
    )


@router.put("/profile", response_model=MeOut)
def update_profile(payload: ProfileUpdateIn, user: CurrentUser, db: DbSession):
    if user.profile is None:
        user.profile = CustomerProfile()
    data = payload.model_dump(exclude_unset=True)
    if "name" in data and data["name"]:
        user.name = data["name"].strip()
    if "phone" in data:
        if not data["phone"]:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Mobile number is required")
        user.profile.phone = data["phone"]
    if "alt_phone" in data:
        user.profile.alt_phone = data["alt_phone"]
    if data.get("marketing_consent") is not None:
        user.profile.marketing_consent = data["marketing_consent"]
    db.commit()
    return get_profile(user, db)


def _own_address(db, user, address_id: int) -> CustomerAddress:
    address = db.get(CustomerAddress, address_id)
    if address is None or address.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Address not found")
    return address


def _clear_default(db, user_id: int) -> None:
    db.execute(update(CustomerAddress).where(CustomerAddress.user_id == user_id).values(is_default=False))


@router.get("/addresses", response_model=list[AddressOut])
def list_addresses(user: CurrentUser, db: DbSession):
    return db.scalars(
        select(CustomerAddress)
        .where(CustomerAddress.user_id == user.id)
        .order_by(CustomerAddress.is_default.desc(), CustomerAddress.id.desc())
    ).all()


@router.post("/addresses", response_model=AddressOut, status_code=status.HTTP_201_CREATED)
def create_address(payload: AddressIn, user: CurrentUser, db: DbSession):
    existing = db.scalars(select(CustomerAddress.id).where(CustomerAddress.user_id == user.id)).all()
    if len(existing) >= 10:
        raise HTTPException(status.HTTP_409_CONFLICT, "You can save up to 10 addresses")
    make_default = payload.is_default or not existing
    if make_default:
        _clear_default(db, user.id)
    # Coordinates are never taken from the client: they are filled in by server-side geocoding when a
    # delivery quote is made, so a customer cannot pin a nearer location to lower the delivery charge.
    address = CustomerAddress(
        user_id=user.id, **payload.model_dump(exclude={"is_default", "lat", "lng"}), is_default=make_default
    )
    db.add(address)
    db.commit()
    db.refresh(address)
    return address


@router.put("/addresses/{address_id}", response_model=AddressOut)
def update_address(address_id: int, payload: AddressIn, user: CurrentUser, db: DbSession):
    address = _own_address(db, user, address_id)
    old = (address.line1, address.line2, address.landmark, address.city, address.state, address.pincode)
    if payload.is_default and not address.is_default:
        _clear_default(db, user.id)
    for key, value in payload.model_dump(exclude={"lat", "lng"}).items():
        if key == "is_default" and not value and address.is_default:
            continue  # a default address stays default until another one is chosen
        setattr(address, key, value)
    new = (address.line1, address.line2, address.landmark, address.city, address.state, address.pincode)
    if old != new:
        address.lat = address.lng = None  # re-geocode on the next quote; stale coordinates must not price a changed address
    db.commit()
    db.refresh(address)
    return address


@router.post("/addresses/{address_id}/default", response_model=AddressOut)
def set_default_address(address_id: int, user: CurrentUser, db: DbSession):
    address = _own_address(db, user, address_id)
    _clear_default(db, user.id)
    address.is_default = True
    db.commit()
    db.refresh(address)
    return address


@router.delete("/addresses/{address_id}", response_model=Message)
def delete_address(address_id: int, user: CurrentUser, db: DbSession):
    address = _own_address(db, user, address_id)
    was_default = address.is_default
    db.delete(address)
    db.flush()
    if was_default:
        other = db.scalars(
            select(CustomerAddress).where(CustomerAddress.user_id == user.id).order_by(CustomerAddress.id.desc())
        ).first()
        if other:
            other.is_default = True
    db.commit()
    return Message(message="Address removed")
