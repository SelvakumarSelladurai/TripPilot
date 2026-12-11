"""Road route schemas for ordered trip itinerary legs."""

from typing import Literal

from pydantic import BaseModel

RouteLegStatus = Literal["ok", "unavailable"]
RouteProviderStatus = Literal["ok", "partial", "unavailable", "disabled"]


class TripRouteLeg(BaseModel):
    from_slug: str
    to_slug: str
    from_day: int
    to_day: int
    status: RouteLegStatus
    distance_meters: float | None = None
    duration_seconds: float | None = None
    geometry: list[tuple[float, float]] | None = None


class TripRoadRoute(BaseModel):
    provider: Literal["openrouteservice"] | None = None
    provider_status: RouteProviderStatus
    legs: list[TripRouteLeg]
