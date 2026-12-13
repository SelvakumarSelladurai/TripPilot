"""Trip metadata, stop details, checklists, and private collaboration contracts."""

from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

from app.schemas.destinations import SLUG_MAX_LENGTH, SLUG_PATTERN
from app.schemas.expenses import Category, Transfer

TripTitle = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=80, pattern=r"^[^\x00]+$"),
]
Slug = Annotated[str, StringConstraints(pattern=SLUG_PATTERN, max_length=SLUG_MAX_LENGTH)]
DayStartTime = Annotated[str, StringConstraints(pattern=r"^(?:[01][0-9]|2[0-3]):[0-5][0-9]$")]
DayStartTimes = Annotated[list[DayStartTime | None], Field(max_length=30)]
VisitDuration = Annotated[int, Field(strict=True, ge=0, le=1440)]
PlannedTime = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=40, pattern=r"^[^\x00]+$"),
]
StopNote = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=500, pattern=r"^[^\x00]+$"),
]
ChecklistLabel = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=120, pattern=r"^[^\x00]+$"),
]
ShareToken = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{43}$", max_length=43)]


def normalize_collaborator_username(value: str) -> str:
    if not 3 <= len(value) <= 32 or not value.isascii() or not value.replace("_", "a").isalnum():
        raise ValueError("Use 3 to 32 ASCII letters, digits, or underscores")
    return value.lower()


CollaboratorUsername = Annotated[
    str,
    StringConstraints(strip_whitespace=True, max_length=64),
    AfterValidator(normalize_collaborator_username),
]
CollaboratorRole = Literal["viewer", "editor"]
TripAccessRole = Literal["owner", "editor", "viewer"]
CollaboratorStatus = Literal["pending", "accepted"]


def validate_trip_date(value: date) -> date:
    if value.year < 1900 or value.year > 2100:
        raise ValueError("Trip start date must be between 1900 and 2100")
    return value


TripDate = Annotated[date, AfterValidator(validate_trip_date)]


class TripStopInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    slug: Slug
    planned_time: PlannedTime | None = None
    note: StopNote | None = None
    visit_duration_minutes: VisitDuration | None = None

    @field_validator("planned_time", "note", mode="before")
    @classmethod
    def blank_to_none(cls, value: object) -> object:
        if isinstance(value, str) and not value.strip():
            return None
        return value


def normalize_stop(value: Slug | TripStopInput) -> TripStopInput:
    return TripStopInput(slug=value) if isinstance(value, str) else value


StopInput = Annotated[Slug | TripStopInput, AfterValidator(normalize_stop)]
Day = Annotated[list[StopInput], Field(max_length=30)]


def unique_stops(value: list[list[TripStopInput]]) -> list[list[TripStopInput]]:
    if any(len(day) != len({stop.slug for stop in day}) for day in value):
        raise ValueError("Each destination can only appear once per day")
    return value


TripDays = Annotated[list[Day], Field(min_length=1, max_length=30), AfterValidator(unique_stops)]


class TripChecklistItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    label: ChecklistLabel
    completed: bool = False


TripChecklist = Annotated[list[TripChecklistItem], Field(max_length=50)]


class TripCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: TripTitle
    day_count: int = Field(default=1, ge=1, le=30)
    days: TripDays | None = None
    start_date: TripDate | None = None
    day_start_times: DayStartTimes | None = None
    checklist: TripChecklist | None = None

    @model_validator(mode="after")
    def match_day_count(self) -> "TripCreate":
        if self.days is not None and len(self.days) != self.day_count:
            raise ValueError("The number of days must match day_count")
        if self.day_start_times is not None and len(self.day_start_times) != self.day_count:
            raise ValueError("Day start times must match the number of days")
        return self


class TripUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: TripTitle
    revision: int = Field(ge=1)
    days: TripDays
    start_date: TripDate | None = None
    day_start_times: DayStartTimes | None = None
    checklist: TripChecklist | None = None

    @model_validator(mode="after")
    def reject_null_checklist(self) -> "TripUpdate":
        if "checklist" in self.model_fields_set and self.checklist is None:
            raise ValueError("Checklist cannot be null")
        if self.day_start_times is not None and len(self.day_start_times) != len(self.days):
            raise ValueError("Day start times must match the number of days")
        return self


class TripOverview(BaseModel):
    title: str
    day_count: int
    stop_count: int
    start_date: date | None = None


class TripSummary(TripOverview):
    id: UUID
    access_role: TripAccessRole = "owner"
    owner_username: str


class TripStop(BaseModel):
    slug: str
    name_en: str
    state: str
    planned_time: str | None = None
    note: str | None = None


class TripItinerary(TripOverview):
    days: list[list[TripStop]]
    checklist: list[TripChecklistItem] | None = None


class SharedBudget(BaseModel):
    budget_paise: int | None
    spent_paise: int
    category_paise: dict[Category, int]
    balances_paise: dict[str, int]
    suggestions: list[Transfer]


class SharedItinerary(TripItinerary):
    budget: SharedBudget | None = None


class ScheduledTripStop(TripStop):
    visit_duration_minutes: VisitDuration | None = None


class TripDetail(TripSummary, TripItinerary):
    days: list[list[ScheduledTripStop]]
    day_start_times: DayStartTimes = Field(default_factory=list)
    checklist: list[TripChecklistItem] = Field(default_factory=list)
    revision: int


class TripShareUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    share_notes: bool | None = None
    share_checklist: bool | None = None
    share_budget: bool | None = Field(default=None, strict=True)


class TripShare(BaseModel):
    token: ShareToken | None
    share_notes: bool = False
    share_checklist: bool = False
    share_budget: bool = False


class ResolveTripShare(BaseModel):
    model_config = ConfigDict(extra="forbid")

    token: ShareToken


class CollaboratorInvite(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: CollaboratorUsername
    role: CollaboratorRole


class CollaboratorRoleUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: CollaboratorRole


class TripCollaborator(BaseModel):
    username: str
    role: CollaboratorRole
    status: CollaboratorStatus
    created_at: datetime


class TripInvitation(TripOverview):
    trip_id: UUID
    owner_username: str
    role: CollaboratorRole
    created_at: datetime
