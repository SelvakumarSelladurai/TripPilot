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
                    "visit_duration_minutes": None,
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


def test_trip_route_enforces_account_isolation_and_keeps_edits_independent_of_provider(
    catalog_client: TestClient, catalog_settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    import httpx2
    from pydantic import SecretStr

    from app.services import routing

    routing.clear_route_cache()
    sign_in(catalog_client, "route_owner")
    try:
        created = catalog_client.post(
            TRIPS,
            json={
                "title": "Tamil Nadu Drive",
                "day_count": 2,
                "days": [["coimbatore", "chennai"], ["madurai"]],
            },
            headers=HEADERS,
        )
        assert created.status_code == 201
        trip_id = created.json()["id"]
        route_path = f"{TRIPS}/{trip_id}/route"

        # Disabled provider still returns ordered legs without errors.
        disabled = catalog_client.get(route_path)
        assert disabled.status_code == 200
        assert disabled.headers["cache-control"] == "no-store"
        disabled_body = disabled.json()
        assert disabled_body["provider"] is None
        assert disabled_body["provider_status"] == "disabled"
        assert [(leg["from_slug"], leg["to_slug"]) for leg in disabled_body["legs"]] == [
            ("coimbatore", "chennai"),
            ("chennai", "madurai"),
        ]
        assert catalog_client.get(f"{route_path}?day=0").status_code == 422

        # Another account cannot read this trip's route; signed-out requests fail with 401.
        with TestClient(create_app(catalog_settings)) as other:
            assert other.get(route_path).status_code == 401
            sign_in(other, "route_other")
            assert other.get(route_path).status_code == 404

        # Enable mocked ORS routing on an app instance sharing the test schema.
        async def ok_ors(_request: httpx2.Request) -> httpx2.Response:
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
                                    [78.5, 11.8],
                                    [80.275, 13.0825],
                                    [78.1198, 9.9252],
                                ],
                            },
                            "properties": {
                                "way_points": [0, 2, 3],
                                "segments": [
                                    {"distance": 497000, "duration": 29700},
                                    {"distance": 462000, "duration": 27000},
                                ],
                            },
                        }
                    ],
                },
            )

        monkeypatch.setattr(
            routing,
            "_build_http_client",
            lambda timeout: httpx2.AsyncClient(
                transport=httpx2.MockTransport(ok_ors), timeout=timeout
            ),
        )
        enabled_settings = catalog_settings.model_copy(
            update={
                "routing_ors_enabled": True,
                "routing_ors_api_key": SecretStr("ors-integration-key"),
            }
        )
        with TestClient(create_app(enabled_settings)) as ors_client:
            sign_in(ors_client, "route_owner", register=False)
            full_route = ors_client.get(route_path)
            assert full_route.status_code == 200
            full_data = full_route.json()
            assert full_data["provider"] == "openrouteservice"
            assert full_data["provider_status"] == "ok"
            assert full_data["legs"][0]["distance_meters"] == 497000
            assert full_data["legs"][1]["distance_meters"] == 462000

            day1_route = ors_client.get(f"{route_path}?day=1")
            assert day1_route.status_code == 200
            assert len(day1_route.json()["legs"]) == 1

            # Provider failure must never block editing the itinerary.
            routing.clear_route_cache()

            async def failing_ors(_request: httpx2.Request) -> httpx2.Response:
                return httpx2.Response(503, json={"error": "upstream unavailable"})

            monkeypatch.setattr(
                routing,
                "_build_http_client",
                lambda timeout: httpx2.AsyncClient(
                    transport=httpx2.MockTransport(failing_ors), timeout=timeout
                ),
            )
            revision = ors_client.get(f"{TRIPS}/{trip_id}").json()["revision"]
            edit = ors_client.put(
                f"{TRIPS}/{trip_id}",
                json={
                    "title": "Tamil Nadu Drive",
                    "revision": revision,
                    "days": [["chennai", "coimbatore"], ["madurai"]],
                },
                headers=HEADERS,
            )
            assert edit.status_code == 204
            unavailable = ors_client.get(route_path)
            assert unavailable.status_code == 200
            assert unavailable.json()["provider_status"] == "unavailable"
    finally:
        catalog_client.cookies.clear()


def test_collaborative_planning_roles_stale_edits_and_revocation(
    catalog_client: TestClient, catalog_settings: Settings
) -> None:
    owner = catalog_client
    sign_in(owner, "collab_owner")
    try:
        created = owner.post(
            TRIPS,
            json={
                "title": "Shared Coastal Trip",
                "day_count": 2,
                "days": [["chennai"], ["madurai"]],
            },
            headers=HEADERS,
        )
        assert created.status_code == 201
        trip_id = created.json()["id"]
        path = f"{TRIPS}/{trip_id}"
        collabs = f"{path}/collaborators"

        with (
            TestClient(create_app(catalog_settings)) as partner,
            TestClient(create_app(catalog_settings)) as outsider,
        ):
            sign_in(partner, "collab_partner")
            sign_in(outsider, "collab_outsider")

            # Validation, unknown accounts, self-invite, and outsider isolation
            assert (
                owner.post(
                    collabs, json={"username": "missing_user", "role": "viewer"}, headers=HEADERS
                ).status_code
                == 404
            )
            assert (
                owner.post(
                    collabs, json={"username": "collab_owner", "role": "editor"}, headers=HEADERS
                ).status_code
                == 422
            )
            assert owner.get(collabs).status_code == 200
            assert outsider.get(collabs).status_code == 404
            assert (
                outsider.post(
                    collabs, json={"username": "collab_partner", "role": "editor"}, headers=HEADERS
                ).status_code
                == 404
            )

            # Invite partner as viewer (case-insensitive username lookup)
            invited = owner.post(
                collabs, json={"username": " Collab_Partner ", "role": "viewer"}, headers=HEADERS
            )
            assert invited.status_code == 201
            assert invited.json()["username"] == "collab_partner"
            assert invited.json()["role"] == "viewer"
            assert invited.json()["status"] == "pending"

            # Duplicate invitation rejected cleanly
            assert (
                owner.post(
                    collabs, json={"username": "collab_partner", "role": "editor"}, headers=HEADERS
                ).status_code
                == 409
            )

            # Pending invitation grants no trip access until accepted
            assert partner.get(TRIPS).json() == []
            assert partner.get(path).status_code == 404
            assert (
                partner.put(
                    path,
                    json={"title": "Premature", "revision": 1, "days": [["ooty"], []]},
                    headers=HEADERS,
                ).status_code
                == 404
            )
            invitations = partner.get(f"{TRIPS}/invitations").json()
            assert len(invitations) == 1
            assert invitations[0]["trip_id"] == trip_id
            assert invitations[0]["owner_username"] == "collab_owner"
            assert invitations[0]["role"] == "viewer"

            # Accept requires CSRF header, then grants viewer read-only access
            assert partner.post(f"{TRIPS}/invitations/{trip_id}/accept").status_code == 403
            assert (
                partner.post(f"{TRIPS}/invitations/{trip_id}/accept", headers=HEADERS).status_code
                == 204
            )
            assert partner.get(f"{TRIPS}/invitations").json() == []

            partner_list = partner.get(TRIPS).json()
            assert len(partner_list) == 1
            assert partner_list[0]["access_role"] == "viewer"
            assert partner_list[0]["owner_username"] == "collab_owner"

            partner_detail = partner.get(path)
            assert partner_detail.status_code == 200
            assert partner_detail.json()["access_role"] == "viewer"
            assert (
                partner.put(
                    path,
                    json={"title": "Viewer Edit", "revision": 1, "days": [["ooty"], []]},
                    headers=HEADERS,
                ).status_code
                == 403
            )
            assert partner.delete(path, headers=HEADERS).status_code == 403
            assert partner.get(f"{path}/share").status_code == 403
            assert partner.put(f"{path}/share", headers=HEADERS).status_code == 403
            assert partner.get(collabs).status_code == 403

            # Owner promotes viewer to editor
            promoted = owner.patch(
                f"{collabs}/collab_partner", json={"role": "editor"}, headers=HEADERS
            )
            assert promoted.status_code == 200
            assert promoted.json()["role"] == "editor"
            assert promoted.json()["status"] == "accepted"

            # Partner edits at rev 1 (becomes rev 2); owner's stale rev 1 returns 409
            assert (
                partner.put(
                    path,
                    json={
                        "title": "Shared Coastal Trip",
                        "revision": 1,
                        "days": [["chennai", "ooty"], ["madurai"]],
                    },
                    headers=HEADERS,
                ).status_code
                == 204
            )
            stale_owner = owner.put(
                path,
                json={
                    "title": "Owner Overwrite",
                    "revision": 1,
                    "days": [["chennai"], ["madurai"]],
                },
                headers=HEADERS,
            )
            assert stale_owner.status_code == 409

            # Concurrent edits at revision 2 serialize cleanly (one 204, one 409)
            def submit(client: TestClient, slug: str) -> int:
                return client.put(
                    path,
                    json={
                        "title": "Shared Coastal Trip",
                        "revision": 2,
                        "days": [[slug], ["madurai"]],
                    },
                    headers=HEADERS,
                ).status_code

            with ThreadPoolExecutor(max_workers=2) as executor:
                f1 = executor.submit(submit, owner, "kochi")
                f2 = executor.submit(submit, partner, "munnar")
                assert sorted([f1.result(), f2.result()]) == [204, 409]

            # Editor still cannot manage public sharing or delete the trip
            assert partner.get(f"{path}/share").status_code == 403
            assert partner.delete(path, headers=HEADERS).status_code == 403
            share_token = owner.put(f"{path}/share", headers=HEADERS).json()["token"]
            public_view = outsider.post("/api/shared-trips/resolve", json={"token": share_token})
            assert public_view.status_code == 200
            assert set(public_view.json()) == {"title", "day_count", "stop_count", "days"}

            # Revoking collaborator removes access immediately
            assert owner.delete(f"{collabs}/collab_partner", headers=HEADERS).status_code == 204
            assert partner.get(TRIPS).json() == []
            assert partner.get(path).status_code == 404
            current_rev = owner.get(path).json()["revision"]
            assert (
                partner.put(
                    path,
                    json={"title": "After Revoke", "revision": current_rev, "days": [["ooty"], []]},
                    headers=HEADERS,
                ).status_code
                == 404
            )

            # Pending invitation can also be declined cleanly by invitee
            assert (
                owner.post(
                    collabs, json={"username": "collab_outsider", "role": "editor"}, headers=HEADERS
                ).status_code
                == 201
            )
            assert (
                outsider.delete(f"{TRIPS}/invitations/{trip_id}", headers=HEADERS).status_code
                == 204
            )
            assert outsider.get(f"{TRIPS}/invitations").json() == []
            assert owner.get(collabs).json() == []
    finally:
        owner.cookies.clear()


def test_transport_settings_permissions_revision_and_leg_cleanup(
    catalog_client: TestClient, catalog_settings: Settings
) -> None:
    from psycopg.errors import CheckViolation

    owner = catalog_client
    sign_in(owner, "transport_owner")
    try:
        created = owner.post(
            TRIPS,
            json={"title": "Travel plan", "day_count": 2, "days": [["ooty"], ["kanchipuram"]]},
            headers=HEADERS,
        )
        assert created.status_code == 201
        trip_id = created.json()["id"]
        path = f"{TRIPS}/{trip_id}"
        transport = f"{path}/transport"
        assert owner.get(transport).json()["mode"] == "car"
        override = {
            "from_day": 1,
            "from_slug": "ooty",
            "to_day": 2,
            "to_slug": "kanchipuram",
            "mode": "bus",
            "distance_km": "490.50",
            "duration_minutes": 550,
            "fare_per_person": "625",
        }
        payload = {"revision": 1, "travelers": 2, "overrides": [override]}
        assert owner.put(transport, json=payload).status_code == 403
        assert (
            owner.put(transport, json={**payload, "travelers": 0}, headers=HEADERS).status_code
            == 422
        )
        assert (
            owner.put(
                transport,
                json={
                    **payload,
                    "overrides": [{**override, "from_slug": "chennai"}],
                },
                headers=HEADERS,
            ).status_code
            == 422
        )
        assert owner.put(transport, json=payload, headers=HEADERS).status_code == 204
        assert owner.put(transport, json=payload, headers=HEADERS).status_code == 409
        assert owner.get(path).json()["revision"] == 2
        day = owner.get(f"{path}/route?journey=true&day=2")
        assert day.status_code == 200
        assert day.headers["cache-control"] == "no-store"
        assert day.json()["legs"][0]["distance_source"] == "manual"
        assert day.json()["summary"]["total_cost"] == "1250.00"
        assert owner.get(f"{path}/route?journey=true&day=1").json()["legs"] == []

        with TestClient(create_app(catalog_settings)) as guest:
            assert guest.get(transport).status_code == 401
            sign_in(guest, "transport_guest")
            assert guest.get(transport).status_code == 404
            assert (
                owner.post(
                    f"{path}/collaborators",
                    json={"username": "transport_guest", "role": "viewer"},
                    headers=HEADERS,
                ).status_code
                == 201
            )
            assert (
                guest.post(f"{TRIPS}/invitations/{trip_id}/accept", headers=HEADERS).status_code
                == 204
            )
            assert guest.get(transport).status_code == 200
            assert (
                guest.put(transport, json={**payload, "revision": 2}, headers=HEADERS).status_code
                == 403
            )
            assert (
                owner.patch(
                    f"{path}/collaborators/transport_guest",
                    json={"role": "editor"},
                    headers=HEADERS,
                ).status_code
                == 200
            )
            assert (
                guest.put(transport, json={**payload, "revision": 2}, headers=HEADERS).status_code
                == 204
            )
            assert (
                owner.delete(f"{path}/collaborators/transport_guest", headers=HEADERS).status_code
                == 204
            )
            assert guest.get(f"{path}/route?journey=true").status_code == 404
            token = owner.put(f"{path}/share", headers=HEADERS).json()["token"]
            public = guest.post("/api/shared-trips/resolve", json={"token": token})
            assert public.status_code == 200
            assert "transport" not in public.json()

        manual_drive = {**override, "mode": "motorcycle", "fare_per_person": None}
        assert (
            owner.put(
                transport,
                json={**payload, "revision": 3, "overrides": [manual_drive]},
                headers=HEADERS,
            ).status_code
            == 204
        )
        assert owner.get(transport).json()["overrides"][0]["fare_per_person"] is None
        with pytest.raises(CheckViolation), owner.app.state.db.connection() as connection:
            connection.execute(
                "UPDATE trip_transport_settings SET travelers = 0 WHERE trip_id = %s",
                (trip_id,),
            )
        assert (
            owner.put(
                path,
                json={
                    "title": "Reordered",
                    "revision": 4,
                    "days": [["kanchipuram"], ["ooty"]],
                },
                headers=HEADERS,
            ).status_code
            == 204
        )
        assert owner.get(transport).json()["overrides"] == []
        assert owner.delete(path, headers=HEADERS).status_code == 204
        with owner.app.state.db.connection() as connection:
            assert connection.execute(
                "SELECT count(*) FROM trip_transport_settings WHERE trip_id = %s",
                (trip_id,),
            ).fetchone() == (0,)
    finally:
        owner.cookies.clear()


def test_private_day_schedules_validate_and_survive_legacy_updates(
    catalog_client: TestClient, catalog_settings: Settings
) -> None:
    client = catalog_client
    sign_in(client, "schedule_owner")
    try:
        itinerary = {
            "title": "Morning trip",
            "day_count": 2,
            "days": [[{"slug": "ooty", "visit_duration_minutes": 90}], ["coimbatore"]],
            "day_start_times": ["08:00", "06:30"],
        }
        for invalid in (["08:00"], ["24:00", None], ["08:00:30", None]):
            response = client.post(
                TRIPS, json={**itinerary, "day_start_times": invalid}, headers=HEADERS
            )
            assert response.status_code == 422
        assert (
            client.post(
                TRIPS,
                json={**itinerary, "days": [[{"slug": "ooty", "visit_duration_minutes": -1}], []]},
                headers=HEADERS,
            ).status_code
            == 422
        )
        created = client.post(TRIPS, json=itinerary, headers=HEADERS)
        assert created.status_code == 201
        path = f"{TRIPS}/{created.json()['id']}"
        detail = client.get(path).json()
        assert detail["day_start_times"] == ["08:00", "06:30"]
        assert detail["days"][0][0]["visit_duration_minutes"] == 90
        assert detail["days"][1][0]["visit_duration_minutes"] is None

        legacy_edit = {"title": "Morning trip", "revision": detail["revision"], "days": [["ooty"]]}
        assert client.put(path, json=legacy_edit, headers=HEADERS).status_code == 204
        saved = client.get(path).json()
        assert saved["day_start_times"] == ["08:00"]
        assert saved["days"][0][0]["visit_duration_minutes"] == 90
        assert client.put(path, json=legacy_edit, headers=HEADERS).status_code == 409

        token = client.put(f"{path}/share", json={"share_notes": True}, headers=HEADERS).json()[
            "token"
        ]
        with TestClient(create_app(catalog_settings)) as guest:
            public_plan = guest.post("/api/shared-trips/resolve", json={"token": token}).json()
            assert "day_start_times" not in public_plan
            assert "visit_duration_minutes" not in public_plan["days"][0][0]

        explicit_clear = {
            **legacy_edit,
            "revision": saved["revision"],
            "days": [[{"slug": "ooty", "visit_duration_minutes": None}]],
            "day_start_times": [None],
        }
        assert client.put(path, json=explicit_clear, headers=HEADERS).status_code == 204
        updated = client.get(path).json()
        assert updated["day_start_times"] == [None]
        assert updated["days"][0][0]["visit_duration_minutes"] is None
        assert client.delete(path, headers=HEADERS).status_code == 204
    finally:
        client.cookies.clear()


def test_expense_access_revision_and_splits(
    catalog_client: TestClient, catalog_settings: Settings
) -> None:
    owner = catalog_client
    sign_in(owner, "budget_owner")
    try:
        trip_id = owner.post(
            TRIPS, headers=HEADERS, json={"title": "Group trip", "day_count": 1}
        ).json()["id"]
        path = f"{TRIPS}/{trip_id}"
        url = f"{path}/expenses"
        initial = owner.get(url)
        assert initial.headers["cache-control"] == "no-store"
        assert initial.json()["budget_paise"] is None
        item = dict(
            label="Lunch",
            category="Food",
            payer="Mira",
            participants=["mira", "Dev", "Sam"],
            amount_paise=10001,
        )
        plan = dict(revision=1, budget_paise=9000, expenses=[item])
        assert owner.put(url, json=plan).status_code == 403
        for invalid in (
            {"amount_paise": 0},
            {"amount_paise": 1.1},
            {"participants": []},
            {"participants": ["Dev", " dev "]},
            {"payer": " "},
            {"category": "Bad"},
        ):
            assert (
                owner.put(
                    url, headers=HEADERS, json={**plan, "expenses": [{**item, **invalid}]}
                ).status_code
                == 422
            )
        result = owner.put(url, headers=HEADERS, json=plan)
        assert result.status_code == 200
        assert result.json()["balances_paise"] == {"Mira": 6667, "Dev": -3334, "Sam": -3333}
        assert result.json()["category_paise"] == {"Food": 10001}
        assert owner.get(url).json() == result.json()
        assert owner.get(path).json()["revision"] == 1
        assert "expenses" not in owner.get(path).json()
        token = owner.put(f"{path}/share", headers=HEADERS).json()["token"]
        public = owner.post("/api/shared-trips/resolve", json={"token": token})
        assert public.status_code == 200
        assert "Lunch" not in public.text
        assert {"expenses", "budget_paise", "balances_paise"}.isdisjoint(public.json())
        assert owner.put(url, headers=HEADERS, json=plan).status_code == 409
        with TestClient(create_app(catalog_settings)) as member:
            assert member.get(url).status_code == 401
            sign_in(member, "budget_member")
            invite = {"username": "budget_member", "role": "viewer"}
            collabs = f"{path}/collaborators"
            assert owner.post(collabs, headers=HEADERS, json=invite).status_code == 201
            assert member.get(url).status_code == 404
            assert (
                member.post(f"{TRIPS}/invitations/{trip_id}/accept", headers=HEADERS).status_code
                == 204
            )
            assert member.get(url).json() == result.json()
            payment = {"revision": 2, "record": result.json()["suggestions"][0]}
            assert member.put(url, headers=HEADERS, json=payment).status_code == 403
            clear = dict(revision=2, budget_paise=None, expenses=[])
            assert member.put(url, headers=HEADERS, json=clear).status_code == 403
            target = f"{collabs}/budget_member"
            assert owner.patch(target, headers=HEADERS, json={"role": "editor"}).status_code == 200
            recorded = member.put(url, headers=HEADERS, json=payment).json()
            assert recorded["balances_paise"]["Dev"] == 0
            assert (
                "repayments"
                not in owner.post("/api/shared-trips/resolve", json={"token": token}).json()
            )
            clear["revision"] = recorded["revision"]
            assert member.put(url, headers=HEADERS, json=clear).status_code == 200
            assert owner.get(url).json()["spent_paise"] == 0
            assert owner.delete(target, headers=HEADERS).status_code == 204
            assert member.get(url).status_code == 404
            assert member.put(url, headers=HEADERS, json=clear).status_code == 404
    finally:
        owner.cookies.clear()


def test_custom_expenses_and_repayments(catalog_client: TestClient) -> None:
    client = catalog_client
    sign_in(client, "split_owner")
    try:
        trip = client.post(TRIPS, headers=HEADERS, json={"title": "Costs", "day_count": 1}).json()
        url = f"{TRIPS}/{trip['id']}/expenses"

        def save(revision, **changes):
            return client.put(url, headers=HEADERS, json={"revision": revision, **changes})

        item = dict(
            label="Ride",
            category="Transport",
            amount_paise=10001,
            payer="Mira",
            participants=["Mira", "Dev"],
            split_type="exact",
            shares=[5000, 5001],
        )
        for invalid in (
            {"shares": [10001]},
            {"shares": [5000, 5000]},
            {"shares": [-1, 10002]},
            {"split_type": "percentage"},
            {"split_type": "equal"},
            {"shares": [True, 10000]},
        ):
            assert save(1, budget_paise=None, expenses=[{**item, **invalid}]).status_code == 422
        saved = save(1, budget_paise=None, expenses=[item]).json()
        assert saved["expenses"] == [item]
        record = dict(sender="Dev", recipient="Mira", amount_paise=3000)
        for invalid in (
            {"sender": "Mira"},
            {"recipient": "Lee"},
            {"amount_paise": 5002},
            {"amount_paise": 0},
        ):
            assert save(2, record={**record, **invalid}).status_code == 422
        paid = save(2, record=record).json()
        assert paid["balances_paise"] == {"Mira": 2001, "Dev": -2001}
        assert paid["spent_paise"] == 10001
        assert client.get(url).json() == paid
        assert save(2, record=record).status_code == 409
        settled = save(3, record=paid["suggestions"][0]).json()
        assert settled["suggestions"] == []
        assert settled["balances_paise"] == {"Mira": 0, "Dev": 0}
        updated = save(4, budget_paise=20000, expenses=[]).json()
        assert updated["spent_paise"] == 0
        assert updated["repayments"] == settled["repayments"]
        assert updated["balances_paise"] == {"Dev": 5001, "Mira": -5001}
        undo = paid["repayments"][0]["id"]
        assert save(5, undo=undo).json()["balances_paise"] == {"Dev": 2001, "Mira": -2001}
        assert save(6, undo=undo).status_code == 422
    finally:
        client.cookies.clear()
