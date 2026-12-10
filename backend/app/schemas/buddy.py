from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.schemas.destinations import SLUG_MAX_LENGTH, SLUG_PATTERN

BUDDY_MESSAGE_LIMIT = 500
BUDDY_CONTEXT_LIMIT = 5
BUDDY_TITLE_LIMIT = 80
BUDDY_MAX_TURNS = 200

DestinationSlug = Annotated[
    str, StringConstraints(pattern=SLUG_PATTERN, max_length=SLUG_MAX_LENGTH)
]
ConversationTitle = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=1,
        max_length=BUDDY_TITLE_LIMIT,
        pattern=r"^[^\x00]+$",
    ),
]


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
    previous_destination_slug: DestinationSlug | None = None
    previous_destination_slugs: list[DestinationSlug] = Field(
        default_factory=list, max_length=BUDDY_CONTEXT_LIMIT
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
    suggested_topics: list[str] = Field(default_factory=list)


class BuddyConversationSummary(BaseModel):
    id: UUID
    title: str
    turn_count: int
    updated_at: datetime


class BuddySavedTurn(BaseModel):
    id: UUID
    position: int
    request: BuddyRequest
    answer: BuddyResponse
    created_at: datetime


class BuddyConversationDetail(BuddyConversationSummary):
    created_at: datetime
    turns: list[BuddySavedTurn]


class BuddyCreateConversation(BuddyRequest):
    model_config = ConfigDict(extra="forbid")

    id: UUID | None = None
    turn_id: UUID | None = None
    title: ConversationTitle | None = None


class BuddyCreateTurn(BuddyRequest):
    model_config = ConfigDict(extra="forbid")

    turn_id: UUID | None = None


class BuddyTurnResult(BaseModel):
    conversation: BuddyConversationSummary
    turn: BuddySavedTurn


class BuddyRenameConversation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: ConversationTitle
