from datetime import datetime

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.core.utils import normalise_phone, valid_pincode
from app.schemas.common import ORMModel


class GoogleVerifyIn(BaseModel):
    id_token: str = Field(min_length=20)


class DevLoginIn(BaseModel):
    email: EmailStr
    name: str | None = Field(default=None, max_length=200)


class UserOut(ORMModel):
    id: int
    email: str
    name: str
    picture_url: str | None = None
    role: str
    phone: str | None = None
    profile_complete: bool
    marketing_consent: bool = False


class AuthOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserOut


class ProfileOut(ORMModel):
    phone: str | None = None
    alt_phone: str | None = None
    marketing_consent: bool = False


class MeOut(BaseModel):
    user: UserOut
    profile: ProfileOut | None = None
    profile_complete: bool
    addresses_count: int = 0


class ProfileUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    phone: str | None = None
    alt_phone: str | None = None
    marketing_consent: bool | None = None

    @field_validator("phone")
    @classmethod
    def _phone(cls, v):
        return normalise_phone(v) if v is not None else v

    @field_validator("alt_phone")
    @classmethod
    def _alt(cls, v):
        return normalise_phone(v) if v else None


class AddressIn(BaseModel):
    label: str = Field(default="Home", max_length=40)
    recipient_name: str = Field(min_length=2, max_length=200)
    phone: str
    line1: str = Field(min_length=3, max_length=300)
    line2: str | None = Field(default=None, max_length=300)
    landmark: str | None = Field(default=None, max_length=200)
    city: str = Field(min_length=2, max_length=100)
    state: str = Field(min_length=2, max_length=100)
    pincode: str
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    is_default: bool = False

    @field_validator("phone")
    @classmethod
    def _phone(cls, v):
        return normalise_phone(v)

    @field_validator("pincode")
    @classmethod
    def _pin(cls, v):
        return valid_pincode(v)


class AddressOut(ORMModel):
    id: int
    label: str
    recipient_name: str
    phone: str
    line1: str
    line2: str | None = None
    landmark: str | None = None
    city: str
    state: str
    pincode: str
    lat: float | None = None
    lng: float | None = None
    is_default: bool
    created_at: datetime
