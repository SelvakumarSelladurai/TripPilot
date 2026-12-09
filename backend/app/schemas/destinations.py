"""Public destination payloads and the shape of the bundled catalog."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

SLUG_PATTERN = r"^[a-z0-9]+(?:-[a-z0-9]+)*$"
SLUG_MAX_LENGTH = 100

CatalogText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
CatalogItems = list[CatalogText]


class DestinationHighlights(BaseModel):
    model_config = ConfigDict(extra="forbid")

    top_attractions: CatalogItems
    local_food: CatalogItems = Field(default_factory=list)
    temples_and_heritage: CatalogItems = Field(default_factory=list)
    shopping: CatalogItems = Field(default_factory=list)
    festivals: CatalogItems = Field(default_factory=list)
    local_experiences: CatalogItems = Field(default_factory=list)
    practical_travel_tips: CatalogItems = Field(default_factory=list)


class DestinationSummary(BaseModel):
    model_config = ConfigDict(extra="forbid")

    slug: str = Field(pattern=SLUG_PATTERN, max_length=SLUG_MAX_LENGTH)
    name_en: CatalogText
    name_ta: CatalogText | None = None
    state: str = Field(default="tamil-nadu", pattern=SLUG_PATTERN, max_length=SLUG_MAX_LENGTH)
    district: CatalogText
    description: CatalogText


class DestinationResponse(DestinationSummary):
    best_time_to_visit: CatalogText | None = None
    aliases: CatalogItems = Field(default_factory=list)
    highlights: DestinationHighlights


class DestinationError(BaseModel):
    detail: str


class DestinationRegion(BaseModel):
    slug: str = Field(pattern=SLUG_PATTERN, max_length=SLUG_MAX_LENGTH)
    name: CatalogText
    kind: Literal["state", "union-territory"]
