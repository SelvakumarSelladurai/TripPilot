from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app

pytestmark = pytest.mark.integration
HEADERS = {"X-TripPilot-Auth": "1"}
TRIPS = "/api/trips"


def sign_in(client: TestClient, username: str, *, register: bool = True) -> None:
    credentials = {"username": username, "password": "long test-only passphrase"}
    if register:
        assert (
            client.post("/api/auth/register", json=credentials, headers=HEADERS).status_code == 201
        )
    assert client.post("/api/auth/login", json=credentials, headers=HEADERS).status_code == 200


def test_persists_ordered_days_and_keeps_trips_private(
    catalog_client: TestClient, catalog_settings: Settings
) -> None:
    assert catalog_client.get(TRIPS).status_code == 401
    sign_in(catalog_client, "trip_owner")
    try:
        form = {"title": " Hill and city trip ", "day_count": 3}
        assert catalog_client.post(TRIPS, json=form).status_code == 403
        created = catalog_client.post(TRIPS, json=form, headers=HEADERS)
        assert created.status_code == 201
        assert created.json()["title"] == "Hill and city trip"
        path = f"{TRIPS}/{created.json()['id']}"
        initial = catalog_client.get(path)
        assert initial.headers["cache-control"] == "no-store"
        assert initial.json()["days"] == [[], [], []]

        plan = {
            "title": "Weekend away",
            "revision": initial.json()["revision"],
            "days": [["new-delhi", "ooty"], ["ooty"]],
        }
        assert catalog_client.put(path, json=plan, headers=HEADERS).status_code == 204
        assert catalog_client.get(TRIPS).json()[0]["stop_count"] == 3
        assert catalog_client.post("/api/auth/logout", headers=HEADERS).status_code == 204
        assert catalog_client.get(path).status_code == 401

        with TestClient(create_app(catalog_settings)) as other:
            sign_in(other, "trip_other")
            assert other.get(TRIPS).json() == []
            assert other.get(path).status_code == 404
            assert other.put(path, json=plan, headers=HEADERS).status_code == 404
            assert other.delete(path, headers=HEADERS).status_code == 404

        sign_in(catalog_client, "trip_owner", register=False)
        current = catalog_client.get(path).json()
        assert current["title"] == "Weekend away"
        assert [[stop["slug"] for stop in day] for day in current["days"]] == plan["days"]
        assert current["days"][0][0]["state"] == "delhi"
        assert catalog_client.delete(path).status_code == 403
        assert catalog_client.delete(path, headers=HEADERS).status_code == 204
        assert catalog_client.get(path).status_code == 404
        with catalog_client.app.state.db.connection() as connection:
            assert connection.execute(
                "SELECT count(*) FROM trip_stops WHERE trip_id = %s", (created.json()["id"],)
            ).fetchone() == (0,)
    finally:
        catalog_client.cookies.clear()


def test_validates_trips_and_rejects_concurrent_stale_updates(catalog_client: TestClient) -> None:
    sign_in(catalog_client, "trip_editor")
    try:
        for invalid in (
            {"title": "  "},
            {"title": "Invalid\x00name"},
            {"title": "Trip", "day_count": 31},
        ):
            assert catalog_client.post(TRIPS, json=invalid, headers=HEADERS).status_code == 422

        created = catalog_client.post(TRIPS, json={"title": "First plan"}, headers=HEADERS)
        path = f"{TRIPS}/{created.json()['id']}"
        plan = {"title": "An update", "revision": 1}
        for invalid_days in ([], [["ooty", "ooty"]], [["unknown-place"]]):
            response = catalog_client.put(
                path, json={**plan, "days": invalid_days}, headers=HEADERS
            )
            assert response.status_code == 422
        assert catalog_client.get(path).json()["revision"] == 1

        def edit(slug: str) -> int:
            return catalog_client.put(
                path, json={**plan, "days": [[slug]]}, headers=HEADERS
            ).status_code

        with ThreadPoolExecutor(max_workers=2) as executor:
            assert sorted(executor.map(edit, ("ooty", "new-delhi"))) == [204, 409]
        current = catalog_client.get(path).json()
        assert current["revision"] == 2
        assert current["stop_count"] == 1
        assert (
            catalog_client.put(path, json={**plan, "days": [[]]}, headers=HEADERS).status_code
            == 409
        )
        assert catalog_client.get(path).json() == current
    finally:
        catalog_client.cookies.clear()


def test_drafts_use_private_saved_places_and_save_only_after_review(
    catalog_client: TestClient, catalog_settings: Settings
) -> None:
    client = catalog_client
    sign_in(client, "draft_owner")
    try:
        for slug in ("munnar", "kochi", "ooty"):
            assert client.put(f"/api/saved-destinations/{slug}", headers=HEADERS).status_code == 204
        request = {"prompt": "Plan a 3-day Kerala trip using my saved places"}
        assert client.post(f"{TRIPS}/draft", json=request).status_code == 403
        response = client.post(f"{TRIPS}/draft", json=request, headers=HEADERS)
        assert response.status_code == 200
        draft = response.json()
        assert draft["source"] == "catalog"
        assert [[stop["slug"] for stop in day] for day in draft["days"]] == [
            ["kochi"],
            ["munnar"],
            [],
        ]
        assert client.get(TRIPS).json() == []

        with TestClient(create_app(catalog_settings)) as other:
            sign_in(other, "draft_other")
            result = other.post(f"{TRIPS}/draft", json=request, headers=HEADERS).json()
            assert result["status"] == "needs_input"
            assert "Save a destination first" in result["message"]

        form = {"title": "My Kerala weekend", "day_count": 3}
        for days in ([["kochi"]], [["unknown-place"], [], []], [["kochi", "kochi"], [], []]):
            assert (
                client.post(TRIPS, json={**form, "days": days}, headers=HEADERS).status_code == 422
            )
        assert client.get(TRIPS).json() == []

        saved = client.post(
            TRIPS, json={**form, "days": [["munnar", "kochi"], [], []]}, headers=HEADERS
        )
        assert saved.status_code == 201
        assert saved.json()["stop_count"] == 2
        trip = client.get(f"{TRIPS}/{saved.json()['id']}").json()
        assert [stop["slug"] for stop in trip["days"][0]] == ["munnar", "kochi"]
        assert trip["revision"] == 1
    finally:
        client.cookies.clear()


def test_persists_trip_dates_stop_details_across_moves_and_checklists(
    catalog_client: TestClient, catalog_settings: Settings
) -> None:
    sign_in(catalog_client, "detail_owner")
    try:
        created = catalog_client.post(
            TRIPS,
            json={
                "title": "Nilgiris schedule",
                "day_count": 2,
                "start_date": "2026-12-20",
                "days": [
                    [{"slug": "ooty", "planned_time": "09:30", "note": " Botanical garden "}],
                    [],
                ],
                "checklist": [{"label": "Book toy train tickets", "completed": False}],
            },
            headers=HEADERS,
        )
        assert created.status_code == 201
        assert created.json()["start_date"] == "2026-12-20"
        trip_id = created.json()["id"]
        path = f"{TRIPS}/{trip_id}"

        listed = catalog_client.get(TRIPS).json()
        assert listed[0]["start_date"] == "2026-12-20"

        loaded = catalog_client.get(path).json()
        assert loaded["start_date"] == "2026-12-20"
        assert loaded["days"][0][0]["planned_time"] == "09:30"
        assert loaded["days"][0][0]["note"] == "Botanical garden"
        assert loaded["checklist"] == [{"label": "Book toy train tickets", "completed": False}]

        # Move stop to Day 2 while preserving planned_time & note, and update checklist
        moved = catalog_client.put(
            path,
            json={
                "title": "Nilgiris schedule",
                "revision": loaded["revision"],
                "start_date": "2026-12-21",
                "days": [
                    [],
                    [{"slug": "ooty", "planned_time": "09:30", "note": "Botanical garden"}],
                ],
                "checklist": [
                    {"label": "Book toy train tickets", "completed": True},
                    {"label": "Pack woolens", "completed": False},
                ],
            },
            headers=HEADERS,
        )
        assert moved.status_code == 204

        refreshed = catalog_client.get(path).json()
        assert refreshed["revision"] == 2
        assert refreshed["start_date"] == "2026-12-21"
        assert refreshed["days"] == [
            [],
            [
                {
                    "slug": "ooty",
                    "name_en": "Ooty",
                    "state": "tamil-nadu",
                    "planned_time": "09:30",
                    "note": "Botanical garden",
                }
            ],
        ]
        assert refreshed["checklist"] == [
            {"label": "Book toy train tickets", "completed": True},
            {"label": "Pack woolens", "completed": False},
        ]

        # Omitting start_date and checklist from an update preserves existing values
        partial = catalog_client.put(
            path,
            json={"title": "Nilgiris revised", "revision": 2, "days": [[], ["ooty"]]},
            headers=HEADERS,
        )
        assert partial.status_code == 204
        after_partial = catalog_client.get(path).json()
        assert after_partial["revision"] == 3
        assert after_partial["start_date"] == "2026-12-21"
        assert after_partial["checklist"] == refreshed["checklist"]

        # Explicit null start_date / [] checklist clears values; stale revision returns 409
        assert (
            catalog_client.put(
                path,
                json={
                    "title": "Stale",
                    "revision": 2,
                    "start_date": None,
                    "days": [[], ["ooty"]],
                    "checklist": [],
                },
                headers=HEADERS,
            ).status_code
            == 409
        )
        assert (
            catalog_client.put(
                path,
                json={
                    "title": "Nilgiris revised",
                    "revision": 3,
                    "start_date": None,
                    "days": [[], [{"slug": "ooty", "planned_time": "  ", "note": ""}]],
                    "checklist": [],
                },
                headers=HEADERS,
            ).status_code
            == 204
        )
        cleared = catalog_client.get(path).json()
        assert cleared["start_date"] is None
        assert cleared["checklist"] == []
        assert cleared["days"][1][0]["planned_time"] is None
        assert cleared["days"][1][0]["note"] is None

        # Validation checks
        for bad_payload in (
            {"title": "Bad", "revision": 4, "days": [[]], "start_date": "1850-01-01"},
            {"title": "Bad", "revision": 4, "days": [[]], "checklist": None},
            {"title": "Bad", "revision": 4, "days": [[]], "checklist": [{"label": "   "}]},
            {
                "title": "Bad",
                "revision": 4,
                "days": [[{"slug": "ooty", "note": "x" * 501}]],
            },
            {
                "title": "Bad",
                "revision": 4,
                "days": [[{"slug": "ooty", "planned_time": "x" * 41}]],
            },
        ):
            assert catalog_client.put(path, json=bad_payload, headers=HEADERS).status_code == 422

        with TestClient(create_app(catalog_settings)) as other:
            sign_in(other, "detail_other")
            assert other.get(path).status_code == 404
    finally:
        catalog_client.cookies.clear()
