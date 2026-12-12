"""Build private travel estimates from the current itinerary and saved transport plan."""

from collections import defaultdict
from decimal import ROUND_HALF_UP, Decimal
from itertools import pairwise
from math import asin, cos, radians, sin, sqrt

from app.core.config import Settings
from app.schemas.transport import (
    PRIVATE_VEHICLES,
    PUBLIC_TRANSPORT,
    JourneyLeg,
    JourneyRoute,
    JourneyTotals,
    LegKey,
    TransportMode,
    TransportSettings,
)
from app.schemas.trips import TripDetail
from app.services.routing import compute_trip_route, load_destination_locations

ORS_PROFILES: dict[TransportMode, str] = {
    "car": "driving-car",
    "bicycle": "cycling-regular",
    "walking": "foot-walking",
}


def straight_line_meters(start: tuple[float, float], end: tuple[float, float]) -> float:
    lat1, lon1 = map(radians, start)
    lat2, lon2 = map(radians, end)
    arc = sin((lat2 - lat1) / 2) ** 2 + cos(lat1) * cos(lat2) * sin((lon2 - lon1) / 2) ** 2
    return 2 * 6_371_000 * asin(sqrt(min(1.0, max(0.0, arc))))


def _sum_known(values):
    known = [value for value in values if value is not None]
    return sum(known) if known else None


def _money(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _totals(
    legs: list[JourneyLeg], settings: TransportSettings, *, include_expenses: bool = False
) -> JourneyTotals:
    meters = _sum_known(leg.distance_meters for leg in legs)
    seconds = _sum_known(leg.duration_seconds for leg in legs)
    fuel = _sum_known(leg.fuel_units for leg in legs)
    energy = _sum_known(leg.energy_cost for leg in legs)
    fares = _sum_known(leg.fare_cost for leg in legs)
    tolls = settings.tolls if include_expenses else Decimal("0")
    parking = settings.parking if include_expenses else Decimal("0")
    cost_partial = any(
        (leg.mode in PRIVATE_VEHICLES and leg.energy_cost is None)
        or (leg.mode in PUBLIC_TRANSPORT and leg.fare_cost is None)
        for leg in legs
    )
    has_cost = energy is not None or fares is not None or tolls or parking
    total = _money((energy or Decimal("0")) + (fares or Decimal("0")) + tolls + parking)
    return JourneyTotals(
        segment_count=len(legs),
        distance_meters=meters,
        duration_seconds=seconds,
        distance_partial=any(leg.distance_meters is None for leg in legs),
        duration_partial=any(leg.duration_seconds is None for leg in legs),
        includes_straight_line=any(leg.distance_source == "straight_line" for leg in legs),
        fuel_units=fuel.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        if fuel is not None
        else None,
        energy_cost=energy,
        fare_cost=fares,
        tolls=tolls,
        parking=parking,
        total_cost=total if has_cost else None,
        cost_per_person=_money(total / settings.travelers) if has_cost else None,
        cost_partial=cost_partial,
    )


async def compute_journey(
    trip: TripDetail, transport: TransportSettings, settings: Settings, day: int | None
) -> JourneyRoute:
    stops = [(day, stop.slug) for day, stops in enumerate(trip.days, 1) for stop in stops]
    pairs: list[LegKey] = [
        (*start, *end) for start, end in pairwise(stops) if day is None or end[0] == day
    ]
    overrides = {leg.key: leg for leg in transport.overrides}
    modes = {key: overrides[key].mode if key in overrides else transport.mode for key in pairs}
    profiles = {
        key: ORS_PROFILES.get(mode)
        for key, mode in modes.items()
        if key not in overrides
        or overrides[key].distance_km is None
        or overrides[key].duration_minutes is None
    }
    route = await compute_trip_route(trip, settings=settings, day=day, profiles_by_leg=profiles)
    provider_legs = {
        (leg.from_day, leg.from_slug, leg.to_day, leg.to_slug): leg for leg in route.legs
    }
    locations = load_destination_locations()
    legs: list[JourneyLeg] = []
    groups: dict[TransportMode, list[JourneyLeg]] = defaultdict(list)
    for key, mode in modes.items():
        leg = provider_legs.get(key)
        routed = leg is not None and leg.status == "ok"
        override = overrides.get(key)
        entry = JourneyLeg(
            from_day=key[0],
            from_slug=key[1],
            to_day=key[2],
            to_slug=key[3],
            mode=mode,
            status="ok" if routed else "unavailable",
            distance_source="unavailable",
            duration_source="unavailable",
        )
        if routed and leg is not None:
            entry.distance_meters = leg.distance_meters
            entry.duration_seconds = leg.duration_seconds
            entry.geometry = leg.geometry
            entry.distance_source = entry.duration_source = "provider"
        if override is not None and override.distance_km is not None:
            entry.distance_meters = float(override.distance_km * 1000)
            entry.distance_source = "manual"
        if override is not None and override.duration_minutes is not None:
            entry.duration_seconds = override.duration_minutes * 60
            entry.duration_source = "manual"
        if entry.distance_meters is None and key[1] in locations and key[3] in locations:
            entry.distance_meters = straight_line_meters(locations[key[1]], locations[key[3]])
            entry.distance_source = "straight_line"
        if (
            mode in PRIVATE_VEHICLES
            and entry.distance_meters is not None
            and entry.distance_source != "straight_line"
            and transport.efficiency is not None
        ):
            entry.fuel_units = Decimal(str(entry.distance_meters)) / 1000 / transport.efficiency
            if transport.energy_price is not None:
                entry.energy_cost = _money(entry.fuel_units * transport.energy_price)
        if override is not None and override.fare_per_person is not None:
            entry.fare_cost = _money(override.fare_per_person * transport.travelers)
        legs.append(entry)
        groups[mode].append(entry)
    return JourneyRoute(
        provider=route.provider,
        provider_status=route.provider_status,
        revision=trip.revision,
        legs=legs,
        transport=transport,
        summary=_totals(legs, transport, include_expenses=day is None),
        by_mode={mode: _totals(group, transport) for mode, group in groups.items()},
    )
