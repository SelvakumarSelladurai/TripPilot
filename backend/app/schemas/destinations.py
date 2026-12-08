"""Public destination payloads and the shape of the bundled catalog."""

from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

SLUG_PATTERN = r"^[a-z0-9]+(?:-[a-z0-9]+)*$"
SLUG_MAX_LENGTH = 100

CatalogText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
CatalogItems = Annotated[list[CatalogText], Field(min_length=1)]


class DestinationHighlights(BaseModel):
    model_config = ConfigDict(extra="forbid")

    top_attractions: CatalogItems
    local_food: CatalogItems
    temples_and_heritage: CatalogItems
    shopping: CatalogItems
    festivals: CatalogItems
    local_experiences: CatalogItems
    practical_travel_tips: CatalogItems


class DestinationResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    slug: str = Field(pattern=SLUG_PATTERN, max_length=SLUG_MAX_LENGTH)
    name_en: CatalogText
    name_ta: CatalogText
    district: CatalogText
    description: CatalogText
    best_time_to_visit: CatalogText
    aliases: CatalogItems
    highlights: DestinationHighlights


class DestinationError(BaseModel):
    detail: str
