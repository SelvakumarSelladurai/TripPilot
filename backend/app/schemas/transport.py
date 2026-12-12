"""Private transport settings and journey estimates."""

from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from app.schemas.trip_routes import TripRoadRoute, TripRouteLeg
from app.schemas.trips import Slug

TransportMode = Literal["car", "motorcycle", "bus", "train", "bicycle", "walking"]
FuelType = Literal["petrol", "diesel", "cng", "electric"]
Money = Annotated[Decimal, Field(ge=0, max_digits=10, decimal_places=2)]
LegKey = tuple[int, str, int, str]
PRIVATE_VEHICLES = {"car", "motorcycle"}
PUBLIC_TRANSPORT = {"bus", "train"}


class LegOverride(BaseModel):
    model_config = ConfigDict(extra="forbid")

    from_day: int = Field(ge=1, le=30)
    from_slug: Slug
    to_day: int = Field(ge=1, le=30)
    to_slug: Slug
    mode: TransportMode
    distance_km: Annotated[Decimal, Field(gt=0, le=50000, decimal_places=2)] | None = None
    duration_minutes: int | None = Field(default=None, ge=1, le=100000)
    fare_per_person: Money | None = None

    @property
    def key(self) -> LegKey:
        return self.from_day, self.from_slug, self.to_day, self.to_slug

    @model_validator(mode="after")
    def validate_fare(self) -> "LegOverride":
        if self.fare_per_person is not None and self.mode not in PUBLIC_TRANSPORT:
            raise ValueError("Fares apply to bus and train")
        return self


class TransportSettings(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mode: TransportMode = "car"
    vehicle_name: (
        Annotated[
            str,
            StringConstraints(
                strip_whitespace=True, min_length=1, max_length=80, pattern=r"^[^\x00]+$"
            ),
        ]
        | None
    ) = None
    fuel_type: FuelType = "petrol"
    efficiency: Annotated[Decimal, Field(ge=Decimal("0.01"), le=1000, decimal_places=2)] | None = (
        None
    )
    energy_price: Money | None = None
    travelers: int = Field(default=1, ge=1, le=100)
    tolls: Money = Decimal("0")
    parking: Money = Decimal("0")
    overrides: list[LegOverride] = Field(default_factory=list, max_length=899)

    @model_validator(mode="after")
    def unique_legs(self) -> "TransportSettings":
        if len(self.overrides) != len({leg.key for leg in self.overrides}):
            raise ValueError("Each journey leg can only have one override")
        return self


class TransportUpdate(TransportSettings):
    revision: int = Field(ge=1)


EstimateSource = Literal["provider", "straight_line", "manual", "unavailable"]


class JourneyLeg(TripRouteLeg):
    mode: TransportMode
    distance_source: EstimateSource
    duration_source: EstimateSource
    fuel_units: Decimal | None = None
    energy_cost: Decimal | None = None
    fare_cost: Decimal | None = None


class JourneyTotals(BaseModel):
    segment_count: int
    distance_meters: float | None
    duration_seconds: float | None
    distance_partial: bool
    duration_partial: bool
    includes_straight_line: bool
    fuel_units: Decimal | None
    energy_cost: Decimal | None
    fare_cost: Decimal | None
    tolls: Decimal
    parking: Decimal
    total_cost: Decimal | None
    cost_per_person: Decimal | None
    cost_partial: bool


class JourneyRoute(TripRoadRoute):
    revision: int
    legs: list[JourneyLeg]
    transport: TransportSettings
    summary: JourneyTotals
    by_mode: dict[TransportMode, JourneyTotals]
