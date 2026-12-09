"""Trip metadata and ordered catalog stops for each day."""

from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

from app.schemas.destinations import SLUG_MAX_LENGTH, SLUG_PATTERN

TripTitle = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=80, pattern=r"^[^\x00]+$"),
]
Slug = Annotated[str, StringConstraints(pattern=SLUG_PATTERN, max_length=SLUG_MAX_LENGTH)]
Day = Annotated[list[Slug], Field(max_length=30)]


class TripCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: TripTitle
    day_count: int = Field(default=1, ge=1, le=30)


class TripUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: TripTitle
    revision: int = Field(ge=1)
    days: list[Day] = Field(min_length=1, max_length=30)

    @field_validator("days")
    @classmethod
    def unique_stops(cls, value: list[Day]) -> list[Day]:
        if any(len(day) != len(set(day)) for day in value):
            raise ValueError("Each destination can only appear once per day")
        return value


class TripSummary(BaseModel):
    id: UUID
    title: str
    day_count: int
    stop_count: int


class TripStop(BaseModel):
    slug: str
    name_en: str
    state: str


class TripDetail(TripSummary):
    revision: int
    days: list[list[TripStop]]
