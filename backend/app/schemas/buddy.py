from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints

from app.schemas.destinations import SLUG_MAX_LENGTH, SLUG_PATTERN

BUDDY_MESSAGE_LIMIT = 500


class BuddyRequest(BaseModel):
    message: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True,
            min_length=1,
            max_length=BUDDY_MESSAGE_LIMIT,
            pattern=r"^[^\x00]*$",
        ),
    ]
    previous_destination_slug: str | None = Field(
        default=None, pattern=SLUG_PATTERN, max_length=SLUG_MAX_LENGTH
    )


class BuddySection(BaseModel):
    title: str
    items: list[str]


class BuddyGuide(BaseModel):
    slug: str
    name: str
    sections: list[BuddySection]


class BuddyResponse(BaseModel):
    message: str
    guides: list[BuddyGuide]
    preserve_destination_context: bool = False
    offer_trip_draft: bool = False
