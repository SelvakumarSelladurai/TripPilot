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
