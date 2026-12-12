"""Road routing via OpenRouteService with caching, fallback, and key isolation."""

import asyncio
import json
import logging
import math
import threading
import time
from collections import OrderedDict
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

import httpx2

from app.core.config import Settings
from app.schemas.transport import LegKey
from app.schemas.trip_routes import TripRoadRoute, TripRouteLeg
from app.schemas.trips import TripDetail

logger = logging.getLogger(__name__)

_LOCATIONS_PATH = Path(__file__).resolve().parent.parent / "data" / "destination_locations.json"
_MAX_WAYPOINTS_PER_REQUEST = 50
_CACHE_MAX_ENTRIES = 512
_CACHE_TTL_SECONDS = 6 * 3600


@dataclass(frozen=True)
class _WaypointStop:
    index: int
    day: int
    slug: str
    latitude: float
    longitude: float


@dataclass(frozen=True)
class _LegPair:
    from_stop: _WaypointStop
    to_stop: _WaypointStop


@dataclass(frozen=True)
class _CachedSegment:
    distance_meters: float
    duration_seconds: float
    geometry: list[tuple[float, float]]
    expires_at: float


_cache_lock = threading.Lock()
_segment_cache: OrderedDict[tuple, _CachedSegment] = OrderedDict()


@lru_cache(maxsize=1)
def load_destination_locations() -> dict[str, tuple[float, float]]:
    raw = json.loads(_LOCATIONS_PATH.read_text(encoding="utf-8"))
    return {
        slug: (float(coords["latitude"]), float(coords["longitude"]))
        for slug, coords in raw.items()
    }


def clear_route_cache() -> None:
    with _cache_lock:
        _segment_cache.clear()


def _get_cached_segment(key: tuple) -> _CachedSegment | None:
    now = time.monotonic()
    with _cache_lock:
        entry = _segment_cache.get(key)
        if entry is None:
            return None
        if entry.expires_at <= now:
            _segment_cache.pop(key, None)
            return None
        _segment_cache.move_to_end(key)
        return entry


def _store_cached_segment(
    key: tuple,
    *,
    distance_meters: float,
    duration_seconds: float,
    geometry: list[tuple[float, float]],
) -> None:
    entry = _CachedSegment(
        distance_meters=distance_meters,
        duration_seconds=duration_seconds,
        geometry=geometry,
        expires_at=time.monotonic() + _CACHE_TTL_SECONDS,
    )
    with _cache_lock:
        _segment_cache[key] = entry
        _segment_cache.move_to_end(key)
        while len(_segment_cache) > _CACHE_MAX_ENTRIES:
            _segment_cache.popitem(last=False)


def _build_http_client(timeout_seconds: float) -> httpx2.AsyncClient:
    return httpx2.AsyncClient(timeout=timeout_seconds)


def _extract_leg_pairs(trip: TripDetail, day: int | None) -> list[_LegPair]:
    locations = load_destination_locations()
    indexed_stops: list[_WaypointStop | None] = []
    if day is not None:
        selected = trip.days[day - 1 : day]
        day_offset = day
    else:
        selected = trip.days
        day_offset = 1

    seq_index = 0
    for offset, stops in enumerate(selected):
        day_number = day_offset + offset
        for stop in stops:
            coords = locations.get(stop.slug)
            if coords is None:
                indexed_stops.append(None)
            else:
                indexed_stops.append(
                    _WaypointStop(
                        index=seq_index,
                        day=day_number,
                        slug=stop.slug,
                        latitude=coords[0],
                        longitude=coords[1],
                    )
                )
            seq_index += 1

    pairs: list[_LegPair] = []
    for idx in range(1, len(indexed_stops)):
        prev_stop = indexed_stops[idx - 1]
        curr_stop = indexed_stops[idx]
        if prev_stop is not None and curr_stop is not None:
            pairs.append(_LegPair(from_stop=prev_stop, to_stop=curr_stop))
    return pairs


def _unavailable_leg(pair: _LegPair) -> TripRouteLeg:
    return TripRouteLeg(
        from_slug=pair.from_stop.slug,
        to_slug=pair.to_stop.slug,
        from_day=pair.from_stop.day,
        to_day=pair.to_stop.day,
        status="unavailable",
    )


def _ok_leg(
    pair: _LegPair,
    *,
    distance_meters: float,
    duration_seconds: float,
    geometry: list[tuple[float, float]],
) -> TripRouteLeg:
    return TripRouteLeg(
        from_slug=pair.from_stop.slug,
        to_slug=pair.to_stop.slug,
        from_day=pair.from_stop.day,
        to_day=pair.to_stop.day,
        status="ok",
        distance_meters=distance_meters,
        duration_seconds=duration_seconds,
        geometry=geometry,
    )


def _parse_ors_geojson(
    payload: Any, waypoint_count: int
) -> list[tuple[float, float, list[tuple[float, float]]]] | None:
    if not isinstance(payload, dict):
        return None
    features = payload.get("features")
    if not isinstance(features, list) or not features:
        return None
    feature = features[0]
    if not isinstance(feature, dict):
        return None

    geometry_obj = feature.get("geometry")
    properties = feature.get("properties")
    if not isinstance(geometry_obj, dict) or not isinstance(properties, dict):
        return None
    if geometry_obj.get("type") != "LineString":
        return None

    raw_coords = geometry_obj.get("coordinates")
    raw_segments = properties.get("segments")
    raw_waypoints = properties.get("way_points")
    if (
        not isinstance(raw_coords, list)
        or not isinstance(raw_segments, list)
        or not isinstance(raw_waypoints, list)
    ):
        return None
    if len(raw_segments) != waypoint_count - 1 or len(raw_waypoints) != waypoint_count:
        return None

    coords: list[tuple[float, float]] = []
    for point in raw_coords:
        if not isinstance(point, (list, tuple)) or len(point) < 2:
            return None
        try:
            lon = float(point[0])
            lat = float(point[1])
        except (TypeError, ValueError):
            return None
        if not (math.isfinite(lat) and math.isfinite(lon)):
            return None
        coords.append((lat, lon))

    if len(coords) < 2:
        return None

    waypoints: list[int] = []
    for idx in raw_waypoints:
        if not isinstance(idx, int) or isinstance(idx, bool) or idx < 0 or idx >= len(coords):
            return None
        if waypoints and idx < waypoints[-1]:
            return None
        waypoints.append(idx)

    parsed: list[tuple[float, float, list[tuple[float, float]]]] = []
    for leg_idx, seg in enumerate(raw_segments):
        if not isinstance(seg, dict):
            return None
        try:
            distance = float(seg["distance"])
            duration = float(seg["duration"])
        except (KeyError, TypeError, ValueError):
            return None
        if (
            not (math.isfinite(distance) and math.isfinite(duration))
            or distance < 0
            or duration < 0
        ):
            return None
        start_idx = waypoints[leg_idx]
        end_idx = waypoints[leg_idx + 1]
        leg_coords = coords[start_idx : end_idx + 1]
        if len(leg_coords) < 2:
            return None
        parsed.append((distance, duration, leg_coords))
    return parsed


@dataclass(frozen=True)
class _BatchOutcome:
    segments: list[tuple[float, float, list[tuple[float, float]]]] | None
    allow_per_leg_fallback: bool
    abort_provider: bool


async def _query_ors(
    client: httpx2.AsyncClient,
    *,
    endpoint: str,
    api_key: str,
    stops: list[_WaypointStop],
) -> _BatchOutcome:
    body = {"coordinates": [[stop.longitude, stop.latitude] for stop in stops]}
    try:
        response = await client.post(
            endpoint,
            json=body,
            headers={
                "Authorization": api_key,
                "Content-Type": "application/json; charset=utf-8",
                "Accept": "application/json, application/geo+json",
            },
        )
    except httpx2.TimeoutException:
        logger.info("OpenRouteService request timed out; falling back")
        return _BatchOutcome(segments=None, allow_per_leg_fallback=False, abort_provider=True)
    except httpx2.HTTPError:
        logger.info("OpenRouteService transport error; falling back")
        return _BatchOutcome(segments=None, allow_per_leg_fallback=False, abort_provider=True)

    if response.status_code != 200:
        logger.info("OpenRouteService returned HTTP %d; falling back", response.status_code)
        # 400/404 can mean a single unroutable island leg inside a batch; split per leg.
        if response.status_code in (400, 404):
            return _BatchOutcome(
                segments=None, allow_per_leg_fallback=len(stops) > 2, abort_provider=False
            )
        return _BatchOutcome(segments=None, allow_per_leg_fallback=False, abort_provider=True)

    try:
        payload = response.json()
    except ValueError:
        logger.info("OpenRouteService returned invalid JSON; falling back")
        return _BatchOutcome(segments=None, allow_per_leg_fallback=False, abort_provider=False)

    parsed = _parse_ors_geojson(payload, len(stops))
    if parsed is None:
        logger.info("OpenRouteService returned unexpected GeoJSON shape; falling back")
        return _BatchOutcome(
            segments=None, allow_per_leg_fallback=len(stops) > 2, abort_provider=False
        )
    return _BatchOutcome(segments=parsed, allow_per_leg_fallback=False, abort_provider=False)


def _group_contiguous_runs(
    leg_indices: list[int], pairs: list[_LegPair], profiles: list[str | None]
) -> list[list[int]]:
    if not leg_indices:
        return []
    runs: list[list[int]] = [[leg_indices[0]]]
    for leg_idx in leg_indices[1:]:
        prev_pair = pairs[runs[-1][-1]]
        curr_pair = pairs[leg_idx]
        if (
            profiles[runs[-1][-1]] == profiles[leg_idx]
            and prev_pair.to_stop.index == curr_pair.from_stop.index
            and len(runs[-1]) + 1 < _MAX_WAYPOINTS_PER_REQUEST
        ):
            runs[-1].append(leg_idx)
        else:
            runs.append([leg_idx])
    return runs


async def compute_trip_route(
    trip: TripDetail,
    *,
    settings: Settings,
    day: int | None = None,
    profiles_by_leg: dict[LegKey, str | None] | None = None,
) -> TripRoadRoute:
    pairs = _extract_leg_pairs(trip, day if profiles_by_leg is None else None)
    if profiles_by_leg is not None and day is not None:
        pairs = [pair for pair in pairs if pair.to_stop.day == day]
    profiles = [
        "driving-car"
        if profiles_by_leg is None
        else profiles_by_leg.get(
            (pair.from_stop.day, pair.from_stop.slug, pair.to_stop.day, pair.to_stop.slug)
        )
        for pair in pairs
    ]
    base_url = settings.routing_ors_base_url.rstrip("/")
    cache_keys = [
        (
            base_url,
            profile,
            pair.from_stop.latitude,
            pair.from_stop.longitude,
            pair.to_stop.latitude,
            pair.to_stop.longitude,
        )
        for pair, profile in zip(pairs, profiles, strict=True)
    ]
    api_key = settings.routing_ors_api_key.get_secret_value().strip()
    if not settings.routing_ors_enabled or not api_key:
        return TripRoadRoute(
            provider=None,
            provider_status="disabled",
            legs=[_unavailable_leg(pair) for pair in pairs],
        )

    if not pairs:
        return TripRoadRoute(provider=None, provider_status="ok", legs=[])

    results: list[TripRouteLeg | None] = [None] * len(pairs)
    uncached_indices: list[int] = []

    for idx, pair in enumerate(pairs):
        if profiles[idx] is None:
            continue
        if pair.from_stop.slug == pair.to_stop.slug or (
            pair.from_stop.latitude == pair.to_stop.latitude
            and pair.from_stop.longitude == pair.to_stop.longitude
        ):
            point = (pair.from_stop.latitude, pair.from_stop.longitude)
            results[idx] = _ok_leg(
                pair, distance_meters=0.0, duration_seconds=0.0, geometry=[point, point]
            )
            continue

        cached = _get_cached_segment(cache_keys[idx])
        if cached is not None:
            results[idx] = _ok_leg(
                pair,
                distance_meters=cached.distance_meters,
                duration_seconds=cached.duration_seconds,
                geometry=cached.geometry,
            )
        else:
            uncached_indices.append(idx)

    if uncached_indices:
        runs = _group_contiguous_runs(uncached_indices, pairs, profiles)
        try:
            async with asyncio.timeout(settings.routing_ors_timeout_seconds):
                async with _build_http_client(settings.routing_ors_timeout_seconds) as client:
                    abort = False
                    for run_leg_indices in runs:
                        if abort:
                            break
                        profile = profiles[run_leg_indices[0]]
                        endpoint = f"{base_url}/v2/directions/{profile}/geojson"
                        stops = [pairs[run_leg_indices[0]].from_stop] + [
                            pairs[i].to_stop for i in run_leg_indices
                        ]
                        outcome = await _query_ors(
                            client, endpoint=endpoint, api_key=api_key, stops=stops
                        )
                        if outcome.segments is not None:
                            for leg_idx, (dist, dur, geom) in zip(
                                run_leg_indices, outcome.segments, strict=True
                            ):
                                pair = pairs[leg_idx]
                                _store_cached_segment(
                                    cache_keys[leg_idx],
                                    distance_meters=dist,
                                    duration_seconds=dur,
                                    geometry=geom,
                                )
                                results[leg_idx] = _ok_leg(
                                    pair,
                                    distance_meters=dist,
                                    duration_seconds=dur,
                                    geometry=geom,
                                )
                            continue

                        if outcome.abort_provider:
                            abort = True
                            continue

                        if outcome.allow_per_leg_fallback:
                            for leg_idx in run_leg_indices:
                                pair = pairs[leg_idx]
                                single = await _query_ors(
                                    client,
                                    endpoint=endpoint,
                                    api_key=api_key,
                                    stops=[pair.from_stop, pair.to_stop],
                                )
                                if single.segments is not None:
                                    dist, dur, geom = single.segments[0]
                                    _store_cached_segment(
                                        cache_keys[leg_idx],
                                        distance_meters=dist,
                                        duration_seconds=dur,
                                        geometry=geom,
                                    )
                                    results[leg_idx] = _ok_leg(
                                        pair,
                                        distance_meters=dist,
                                        duration_seconds=dur,
                                        geometry=geom,
                                    )
                                elif single.abort_provider:
                                    abort = True
                                    break
        except TimeoutError:
            logger.info("OpenRouteService route computation timed out; falling back")

    final_legs = [
        results[idx] if results[idx] is not None else _unavailable_leg(pairs[idx])
        for idx in range(len(pairs))
    ]
    used_ors = any(leg.status == "ok" and leg.from_slug != leg.to_slug for leg in final_legs)
    ok_count = sum(leg.status == "ok" for leg in final_legs)
    if ok_count == len(final_legs):
        return TripRoadRoute(
            provider="openrouteservice" if used_ors else None,
            provider_status="ok",
            legs=final_legs,
        )
    if ok_count > 0:
        return TripRoadRoute(
            provider="openrouteservice" if used_ors else None,
            provider_status="partial",
            legs=final_legs,
        )
    return TripRoadRoute(provider=None, provider_status="unavailable", legs=final_legs)
