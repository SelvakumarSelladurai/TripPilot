"""Trip metadata and ordered catalog stops for each day."""

from typing import Annotated
from uuid import UUID

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    model_validator,
)

from app.schemas.destinations import SLUG_MAX_LENGTH, SLUG_PATTERN

TripTitle = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=80, pattern=r"^[^\x00]+$"),
]
Slug = Annotated[str, StringConstraints(pattern=SLUG_PATTERN, max_length=SLUG_MAX_LENGTH)]
Day = Annotated[list[Slug], Field(max_length=30)]
ShareToken = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{43}$", max_length=43)]


def unique_stops(value: list[Day]) -> list[Day]:
    if any(len(day) != len(set(day)) for day in value):
        raise ValueError("Each destination can only appear once per day")
    return value


TripDays = Annotated[list[Day], Field(min_length=1, max_length=30), AfterValidator(unique_stops)]


class TripCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: TripTitle
    day_count: int = Field(default=1, ge=1, le=30)
    days: TripDays | None = None

    @model_validator(mode="after")
    def match_day_count(self) -> "TripCreate":
        if self.days is not None and len(self.days) != self.day_count:
            raise ValueError("The number of days must match day_count")
        return self


class TripUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: TripTitle
    revision: int = Field(ge=1)
    days: TripDays


class TripOverview(BaseModel):
    title: str
    day_count: int
    stop_count: int


class TripSummary(TripOverview):
    id: UUID


class TripStop(BaseModel):
    slug: str
    name_en: str
    state: str


class TripItinerary(TripOverview):
    days: list[list[TripStop]]


class TripDetail(TripSummary, TripItinerary):
    revision: int


class TripShare(BaseModel):
    token: ShareToken | None


class ResolveTripShare(BaseModel):
    model_config = ConfigDict(extra="forbid")

    token: ShareToken
