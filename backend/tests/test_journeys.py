import asyncio
from decimal import Decimal
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.core.config import Settings
from app.schemas.transport import LegOverride, TransportSettings
from app.schemas.trips import ScheduledTripStop, TripDetail
from app.services.journeys import compute_journey, straight_line_meters


def trip_with(*days: list[str]) -> TripDetail:
    return TripDetail(
        id=uuid4(),
        title="Journey",
        day_count=len(days),
        stop_count=sum(map(len, days)),
        revision=1,
        owner_username="traveler",
        days=[
            [
                ScheduledTripStop(slug=slug, name_en=slug.capitalize(), state="tamil-nadu")
                for slug in day
            ]
            for day in days
        ],
    )


@pytest.mark.parametrize(
    ("origin", "destination"),
    [
        ("ooty", "kanchipuram"),
        ("coimbatore", "chennai"),
        ("madurai", "rameswaram"),
        ("chennai", "mahabalipuram"),
        ("new-delhi", "chennai"),
    ],
)
def test_disabled_routing_has_labeled_distance_but_no_assumed_time_or_cost(origin, destination):
    trip = trip_with([origin, destination])
    transport = TransportSettings(efficiency=Decimal("15"), energy_price=Decimal("100"))
    settings = Settings(_env_file=None, routing_ors_enabled=False)
    journey = asyncio.run(compute_journey(trip, transport, settings, None))
    leg = journey.legs[0]
    assert journey.provider_status == "disabled"
    assert leg.distance_source == "straight_line"
    assert leg.distance_meters > 0
    assert leg.duration_seconds is None
    assert journey.summary.total_cost is None
    assert journey.summary.cost_partial
    assert journey.summary.includes_straight_line


@pytest.mark.parametrize("fuel", ["petrol", "diesel", "cng", "electric"])
def test_mixed_mode_daily_totals_and_decimal_costs(fuel):
    trip = trip_with(["ooty", "coimbatore"], [], ["chennai", "unknown-place"])
    transport = TransportSettings(
        fuel_type=fuel,
        efficiency=Decimal("15"),
        energy_price=Decimal("99.99"),
        travelers=3,
        tolls=Decimal("22.35"),
        parking=Decimal("8"),
        overrides=[
            LegOverride(
                from_day=1,
                from_slug="ooty",
                to_day=1,
                to_slug="coimbatore",
                mode="car",
                distance_km=Decimal("75"),
                duration_minutes=150,
            ),
            LegOverride(
                from_day=1,
                from_slug="coimbatore",
                to_day=3,
                to_slug="chennai",
                mode="train",
                distance_km=Decimal("500"),
                duration_minutes=420,
                fare_per_person=Decimal("123.45"),
            ),
        ],
    )
    settings = Settings(_env_file=None, routing_ors_enabled=False)
    whole = asyncio.run(compute_journey(trip, transport, settings, None))
    day_one = asyncio.run(compute_journey(trip, transport, settings, 1))
    day_two = asyncio.run(compute_journey(trip, transport, settings, 2))
    arrival = asyncio.run(compute_journey(trip, transport, settings, 3))
    assert whole.summary.segment_count == 3
    assert whole.summary.distance_meters == 575_000
    assert whole.summary.duration_seconds == 34_200
    assert whole.summary.distance_partial
    assert whole.summary.duration_partial
    assert whole.summary.fuel_units == Decimal("5.00")
    assert whole.summary.energy_cost == Decimal("499.95")
    assert whole.summary.fare_cost == Decimal("370.35")
    assert whole.summary.total_cost == Decimal("900.65")
    assert whole.summary.cost_per_person == Decimal("300.22")
    assert whole.by_mode["train"].distance_meters == 500_000
    assert day_one.summary.distance_meters + arrival.summary.distance_meters == 575_000
    assert day_two.summary.distance_meters is None
    assert day_two.summary.segment_count == 0
    assert arrival.summary.total_cost == Decimal("370.35")
    assert arrival.legs[1].distance_source == "unavailable"


def test_coordinate_calculation_and_transport_limits():
    assert straight_line_meters((0, 0), (0, 1)) == pytest.approx(111195, abs=1)
    for invalid in [{"efficiency": 0}, {"energy_price": "-2"}, {"travelers": 0}, {"mode": "boat"}]:
        with pytest.raises(ValidationError):
            TransportSettings.model_validate(invalid)
