from typing import Generic, TypeVar

from pydantic import BaseModel, ConfigDict

T = TypeVar("T")


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int


class Message(BaseModel):
    message: str


class Ref(ORMModel):
    id: int
    name: str
    slug: str


class TrackIn(BaseModel):
    """Public tracking lookup. Sent in the request body so the mobile number never appears in a URL."""

    reference: str
    phone: str | None = None
