"""Requests and responses for transient trip drafts."""

from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints

from app.core.regions import validate_state
from app.schemas.buddy import BUDDY_MESSAGE_LIMIT
from app.schemas.trips import Slug, TripStop

MAX_DRAFT_DAYS = 7
DraftDay = Annotated[list[Slug], Field(max_length=3)]
RegionSlug = Annotated[Slug, AfterValidator(validate_state)]


class TripDraftRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    prompt: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True, max_length=BUDDY_MESSAGE_LIMIT, pattern=r"^[^\x00]*$"
        ),
    ] = ""
    state: RegionSlug | None = None
    day_count: int | None = Field(default=None, ge=1, le=MAX_DRAFT_DAYS)
    saved_only: bool | None = None


class TripDraftSelection(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    days: list[DraftDay] = Field(min_length=1, max_length=MAX_DRAFT_DAYS)


class TripDraft(BaseModel):
    status: Literal["draft"] = "draft"
    source: Literal["gemini", "catalog"]
    title: str
    state: str
    saved_only: bool
    days: list[list[TripStop]]
    options: list[TripStop]


class TripDraftNeedsInput(BaseModel):
    status: Literal["needs_input"] = "needs_input"
    message: str
