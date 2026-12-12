import asyncio
import json
import logging
from uuid import uuid4

import httpx2
import pytest
from pydantic import SecretStr

from app.core.config import Settings
from app.db.seed import load_catalog
from app.schemas.trips import ScheduledTripStop, TripDetail
from app.services import routing


@pytest.fixture(autouse=True)
def _reset_route_cache() -> None:
    routing.clear_route_cache()


def _trip(
    days: list[list[tuple[str, str, str]]], *, title: str = "Secret Trip Title"
) -> TripDetail:
    stop_days = [
        [ScheduledTripStop(slug=slug, name_en=name, state=state) for slug, name, state in day]
        for day in days
    ]
    return TripDetail(
        id=uuid4(),
        title=title,
        day_count=len(stop_days),
        stop_count=sum(len(d) for d in stop_days),
        revision=1,
        owner_username="route_tester",
        days=stop_days,
    )


def _coimbatore_chennai_trip() -> TripDetail:
    return _trip(
        [
            [
                ("coimbatore", "Coimbatore", "tamil-nadu"),
                ("chennai", "Chennai", "tamil-nadu"),
            ]
        ]
    )


def test_every_catalog_destination_has_india_bounded_coordinates() -> None:
    locations = routing.load_destination_locations()
    catalog = load_catalog()
    assert set(locations) == {entry.slug for entry in catalog}
    for lat, lon in locations.values():
        assert 6.0 <= lat <= 38.0
        assert 68.0 <= lon <= 98.0


def test_compute_trip_route_disabled_makes_no_http_calls(monkeypatch: pytest.MonkeyPatch) -> None:
    called = False

    def fail_build(_timeout: float):
        nonlocal called
        called = True
        raise AssertionError("HTTP client should not be created when routing is disabled")

    monkeypatch.setattr(routing, "_build_http_client", fail_build)
    settings = Settings(_env_file=None, environment="test", routing_ors_enabled=False)
    route = asyncio.run(routing.compute_trip_route(_coimbatore_chennai_trip(), settings=settings))
    assert not called
    assert route.provider is None
    assert route.provider_status == "disabled"
    assert len(route.legs) == 1
    assert route.legs[0].status == "unavailable"
    assert route.legs[0].from_slug == "coimbatore"
    assert route.legs[0].to_slug == "chennai"


def test_compute_trip_route_queries_ors_geojson_and_caches_legs(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    requests: list[httpx2.Request] = []

    async def respond(request: httpx2.Request) -> httpx2.Response:
        requests.append(request)
        return httpx2.Response(
            200,
            json={
                "type": "FeatureCollection",
                "features": [
                    {
                        "type": "Feature",
                        "geometry": {
                            "type": "LineString",
                            "coordinates": [
                                [76.96333, 11.00083],
                                [78.15, 11.66],
                                [80.275, 13.0825],
                            ],
                        },
                        "properties": {
                            "way_points": [0, 2],
                            "segments": [{"distance": 497250.4, "duration": 29700.2}],
                        },
                    }
                ],
            },
        )

    monkeypatch.setattr(
        routing,
        "_build_http_client",
        lambda timeout: httpx2.AsyncClient(
            transport=httpx2.MockTransport(respond), timeout=timeout
        ),
    )
    settings = Settings(
        _env_file=None,
        environment="test",
        routing_ors_enabled=True,
        routing_ors_api_key=SecretStr("ors-secret-token"),
        routing_ors_base_url="https://api.heigit.org/openrouteservice/",
    )

    trip = _coimbatore_chennai_trip()
    first = asyncio.run(routing.compute_trip_route(trip, settings=settings))
    assert len(requests) == 1
    req = requests[0]
    assert req.method == "POST"
    assert (
        str(req.url) == "https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson"
    )
    assert req.headers["Authorization"] == "ors-secret-token"
    sent_body = json.loads(req.content)
    assert sent_body == {"coordinates": [[76.96333, 11.00083], [80.275, 13.0825]]}

    assert first.provider == "openrouteservice"
    assert first.provider_status == "ok"
    assert len(first.legs) == 1
    leg = first.legs[0]
    assert leg.status == "ok"
    assert leg.distance_meters == pytest.approx(497250.4)
    assert leg.duration_seconds == pytest.approx(29700.2)
    assert leg.geometry == [(11.00083, 76.96333), (11.66, 78.15), (13.0825, 80.275)]

    # Second call reuses the cached segment with zero external requests.
    second = asyncio.run(routing.compute_trip_route(trip, settings=settings))
    assert second == first
    assert len(requests) == 1

    # A different profile for the same coordinates must miss the car route cache.
    profiles = {(1, "coimbatore", 1, "chennai"): "cycling-regular"}
    cycling = asyncio.run(
        routing.compute_trip_route(trip, settings=settings, profiles_by_leg=profiles)
    )
    assert len(requests) == 2
    assert requests[-1].url.path.endswith("/cycling-regular/geojson")
    assert cycling.legs[0].distance_meters == pytest.approx(497250.4)
    assert (
        asyncio.run(routing.compute_trip_route(trip, settings=settings, profiles_by_leg=profiles))
        == cycling
    )
    assert len(requests) == 2


def test_compute_trip_route_splits_batch_when_island_leg_fails(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls: list[list[list[float]]] = []

    async def respond(request: httpx2.Request) -> httpx2.Response:
        coords = json.loads(request.content)["coordinates"]
        calls.append(coords)
        if len(coords) == 3:
            return httpx2.Response(
                404, json={"error": {"code": 2010, "message": "Route not found"}}
            )
        # Coimbatore -> Chennai succeeds; Chennai -> Sri Vijaya Puram has no road
        if abs(coords[1][0] - 80.275) < 1e-4:
            return httpx2.Response(
                200,
                json={
                    "type": "FeatureCollection",
                    "features": [
                        {
                            "type": "Feature",
                            "geometry": {
                                "type": "LineString",
                                "coordinates": [[76.96333, 11.00083], [80.275, 13.0825]],
                            },
                            "properties": {
                                "way_points": [0, 1],
                                "segments": [{"distance": 495000, "duration": 29000}],
                            },
                        }
                    ],
                },
            )
        return httpx2.Response(404, json={"error": {"code": 2010, "message": "Route not found"}})

    monkeypatch.setattr(
        routing,
        "_build_http_client",
        lambda timeout: httpx2.AsyncClient(
            transport=httpx2.MockTransport(respond), timeout=timeout
        ),
    )
    settings = Settings(
        _env_file=None,
        environment="test",
        routing_ors_enabled=True,
        routing_ors_api_key=SecretStr("ors-key"),
    )
    trip = _trip(
        [
            [
                ("coimbatore", "Coimbatore", "tamil-nadu"),
                ("chennai", "Chennai", "tamil-nadu"),
            ],
            [("sri-vijaya-puram", "Sri Vijaya Puram", "andaman-and-nicobar-islands")],
        ]
    )

    route = asyncio.run(routing.compute_trip_route(trip, settings=settings))
    assert len(calls) == 3
    assert route.provider == "openrouteservice"
    assert route.provider_status == "partial"
    assert [leg.status for leg in route.legs] == ["ok", "unavailable"]
    assert route.legs[0].from_day == 1
    assert route.legs[0].to_day == 1
    assert route.legs[1].from_day == 1
    assert route.legs[1].to_day == 2


@pytest.mark.parametrize("status_code", [429, 503])
def test_compute_trip_route_isolates_provider_failures_and_redacts_logs(
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
    status_code: int,
) -> None:
    calls = 0

    async def respond(_request: httpx2.Request) -> httpx2.Response:
        nonlocal calls
        calls += 1
        return httpx2.Response(status_code, json={"error": "secret quota detail"})

    monkeypatch.setattr(
        routing,
        "_build_http_client",
        lambda timeout: httpx2.AsyncClient(
            transport=httpx2.MockTransport(respond), timeout=timeout
        ),
    )
    settings = Settings(
        _env_file=None,
        environment="test",
        routing_ors_enabled=True,
        routing_ors_api_key=SecretStr("top-secret-ors-key"),
    )
    trip = _trip(
        [
            [
                ("coimbatore", "Coimbatore", "tamil-nadu"),
                ("chennai", "Chennai", "tamil-nadu"),
                ("madurai", "Madurai", "tamil-nadu"),
            ]
        ],
        title="Honeymoon Private Notes",
    )

    with caplog.at_level(logging.INFO):
        route = asyncio.run(routing.compute_trip_route(trip, settings=settings))

    assert calls == 1
    assert route.provider is None
    assert route.provider_status == "unavailable"
    assert all(leg.status == "unavailable" for leg in route.legs)
    log_text = caplog.text
    assert "top-secret-ors-key" not in log_text
    assert "Honeymoon Private Notes" not in log_text
    assert str(trip.id) not in log_text
    assert "secret quota detail" not in log_text


def test_compute_trip_route_handles_timeout_and_day_scoping(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def timeout_respond(_request: httpx2.Request) -> httpx2.Response:
        raise httpx2.ReadTimeout("timed out")

    monkeypatch.setattr(
        routing,
        "_build_http_client",
        lambda timeout: httpx2.AsyncClient(
            transport=httpx2.MockTransport(timeout_respond), timeout=timeout
        ),
    )
    settings = Settings(
        _env_file=None,
        environment="test",
        routing_ors_enabled=True,
        routing_ors_api_key=SecretStr("ors-key"),
    )
    trip = _trip(
        [
            [("coimbatore", "Coimbatore", "tamil-nadu"), ("ooty", "Ooty", "tamil-nadu")],
            [("ooty", "Ooty", "tamil-nadu")],
        ]
    )

    whole_timed_out = asyncio.run(routing.compute_trip_route(trip, settings=settings))
    assert whole_timed_out.provider is None
    assert whole_timed_out.provider_status == "partial"
    assert [leg.status for leg in whole_timed_out.legs] == ["unavailable", "ok"]
    assert whole_timed_out.legs[1].distance_meters == 0.0

    day1_only = asyncio.run(routing.compute_trip_route(trip, settings=settings, day=1))
    assert day1_only.provider is None
    assert day1_only.provider_status == "unavailable"

    day2 = asyncio.run(routing.compute_trip_route(trip, settings=settings, day=2))
    assert day2.provider is None
    assert day2.provider_status == "ok"
    assert day2.legs == []
