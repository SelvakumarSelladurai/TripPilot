from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app

pytestmark = pytest.mark.integration
HEADERS = {"X-TripPilot-Auth": "1"}
RESOLVE = "/api/shared-trips/resolve"


def sign_in(client: TestClient, username: str) -> None:
    credentials = {"username": username, "password": "long test-only passphrase"}
    assert client.post("/api/auth/register", json=credentials, headers=HEADERS).status_code == 201
    assert client.post("/api/auth/login", json=credentials, headers=HEADERS).status_code == 200


def test_share_is_owner_controlled_read_only_and_revocable(
    catalog_client: TestClient, catalog_settings: Settings
) -> None:
    owner = catalog_client
    sign_in(owner, "share_owner")
    try:
        created = owner.post(
            "/api/trips",
            json={"title": "Weekend plans", "day_count": 2, "days": [["ooty"], ["kochi"]]},
            headers=HEADERS,
        )
        assert created.status_code == 201
        trip_id = created.json()["id"]
        path = f"/api/trips/{trip_id}"
        share = f"{path}/share"
        private = owner.get(share)
        assert private.json() == {
            "token": None,
            "share_notes": False,
            "share_checklist": False,
            "share_budget": False,
        }
        assert private.headers["cache-control"] == "no-store"
        assert owner.put(share).status_code == 403
        assert owner.delete(share).status_code == 403

        with TestClient(create_app(catalog_settings)) as other:
            assert other.get(share).status_code == 401
            assert other.post(RESOLVE, json={"token": "A" * 43}).status_code == 404
            invalid = other.post(RESOLVE, json={"token": "not a token"})
            assert invalid.status_code == 422
            assert invalid.json() == {"detail": "Invalid shared trip link"}
            assert invalid.headers["cache-control"] == "no-store"

            with ThreadPoolExecutor(max_workers=2) as executor:
                responses = list(
                    executor.map(lambda _: owner.put(share, headers=HEADERS), range(2))
                )
            assert all(response.status_code == 200 for response in responses)
            token = responses[0].json()["token"]
            assert len(token) == 43
            assert responses[1].json()["token"] == token
            assert owner.get(share).json() == {
                "token": token,
                "share_notes": False,
                "share_checklist": False,
                "share_budget": False,
            }
            assert "share_token" not in owner.get(path).json()

            published = other.post(RESOLVE, json={"token": token})
            assert published.status_code == 200
            assert published.headers["cache-control"] == "no-store"
            assert set(published.json()) == {"title", "day_count", "stop_count", "days"}
            assert [[stop["slug"] for stop in day] for day in published.json()["days"]] == [
                ["ooty"],
                ["kochi"],
            ]
            assert other.get(path).status_code == 401

            sign_in(other, "share_other")
            assert other.get(share).status_code == 404
            assert other.put(share, headers=HEADERS).status_code == 404
            assert other.delete(share, headers=HEADERS).status_code == 404
            assert other.get(path).status_code == 404
            assert (
                other.put(
                    path, json={"title": "Overwrite", "revision": 1, "days": [[]]}, headers=HEADERS
                ).status_code
                == 404
            )

            assert (
                owner.put(
                    path,
                    json={"title": "Updated plans", "revision": 1, "days": [["kochi"], []]},
                    headers=HEADERS,
                ).status_code
                == 204
            )
            updated = other.post(RESOLVE, json={"token": token}).json()
            assert updated["title"] == "Updated plans"
            assert updated["days"][1] == []
            assert owner.delete(share, headers=HEADERS).status_code == 204
            assert owner.delete(share, headers=HEADERS).status_code == 204
            assert owner.get(share).json() == {
                "token": None,
                "share_notes": False,
                "share_checklist": False,
                "share_budget": False,
            }
            revoked = other.post(RESOLVE, json={"token": token})
            assert revoked.status_code == 404
            assert revoked.headers["cache-control"] == "no-store"
            replacement = owner.put(share, headers=HEADERS).json()["token"]
            assert replacement != token
            assert other.post(RESOLVE, json={"token": token}).status_code == 404
            assert other.post(RESOLVE, json={"token": replacement}).status_code == 200
            assert owner.delete(path, headers=HEADERS).status_code == 204
            assert other.post(RESOLVE, json={"token": replacement}).status_code == 404
    finally:
        owner.cookies.clear()


def test_share_keeps_personal_notes_and_checklist_private_unless_explicitly_shared(
    catalog_client: TestClient, catalog_settings: Settings
) -> None:
    owner = catalog_client
    sign_in(owner, "privacy_owner")
    try:
        created = owner.post(
            "/api/trips",
            json={
                "title": "Kerala holiday",
                "day_count": 2,
                "start_date": "2026-12-24",
                "days": [
                    [{"slug": "kochi", "planned_time": "10:00", "note": "Private hotel PIN 1234"}],
                    [{"slug": "munnar"}],
                ],
                "checklist": [{"label": "Carry passport", "completed": True}],
            },
            headers=HEADERS,
        )
        assert created.status_code == 201
        trip_id = created.json()["id"]
        share_url = f"/api/trips/{trip_id}/share"

        enabled = owner.put(share_url, headers=HEADERS)
        assert enabled.status_code == 200
        share_data = enabled.json()
        assert share_data["share_notes"] is False
        assert share_data["share_checklist"] is False
        token = share_data["token"]

        with TestClient(create_app(catalog_settings)) as guest:
            private_default = guest.post(RESOLVE, json={"token": token}).json()
            assert private_default["start_date"] == "2026-12-24"
            assert private_default["days"][0][0]["planned_time"] == "10:00"
            assert "note" not in private_default["days"][0][0]
            assert "checklist" not in private_default

            # Opt in to sharing notes only (token remains unchanged)
            notes_only = owner.put(share_url, json={"share_notes": True}, headers=HEADERS).json()
            assert notes_only == {
                "token": token,
                "share_notes": True,
                "share_checklist": False,
                "share_budget": False,
            }
            with_notes = guest.post(RESOLVE, json={"token": token}).json()
            assert with_notes["days"][0][0]["note"] == "Private hotel PIN 1234"
            assert "checklist" not in with_notes

            # Opt in to sharing checklist too
            both = owner.put(share_url, json={"share_checklist": True}, headers=HEADERS).json()
            assert both == {
                "token": token,
                "share_notes": True,
                "share_checklist": True,
                "share_budget": False,
            }
            with_both = guest.post(RESOLVE, json={"token": token}).json()
            assert with_both["days"][0][0]["note"] == "Private hotel PIN 1234"
            assert with_both["checklist"] == [{"label": "Carry passport", "completed": True}]

            # Turning off sharing resets share_notes and share_checklist to false
            assert owner.delete(share_url, headers=HEADERS).status_code == 204
            re_enabled = owner.put(share_url, headers=HEADERS).json()
            assert re_enabled["share_notes"] is False
            assert re_enabled["share_checklist"] is False
            re_shared = guest.post(RESOLVE, json={"token": re_enabled["token"]}).json()
            assert "note" not in re_shared["days"][0][0]
            assert "checklist" not in re_shared
    finally:
        owner.cookies.clear()


def test_public_budget_is_opt_in_and_only_exposes_summary(catalog_client: TestClient):
    owner = catalog_client
    sign_in(owner, "budget_link")
    try:
        trip = owner.post(
            "/api/trips", json={"title": "Group", "day_count": 1}, headers=HEADERS
        ).json()
        path = f"/api/trips/{trip['id']}"
        share = f"{path}/share"
        token = owner.put(share, headers=HEADERS).json()["token"]
        item = dict(
            label="Secret purchase",
            category="Food",
            payer="Mira",
            participants=["Mira", "Dev"],
            amount_paise=2000,
        )
        owner.put(
            f"{path}/expenses",
            headers=HEADERS,
            json=dict(revision=1, budget_paise=3000, expenses=[item]),
        )

        def resolve():
            return owner.post(RESOLVE, json={"token": token}).json()

        assert "budget" not in resolve()
        assert owner.put(share, headers=HEADERS, json={"share_budget": "true"}).status_code == 422
        assert (
            owner.put(share, headers=HEADERS, json={"share_budget": True}).json()["token"] == token
        )
        assert resolve()["budget"] == dict(
            budget_paise=3000,
            spent_paise=2000,
            category_paise={"Food": 2000},
            balances_paise={"Dev": -1000, "Mira": 1000},
            suggestions=[dict(sender="Dev", recipient="Mira", amount_paise=1000)],
        )
        owner.put(
            f"{path}/expenses",
            headers=HEADERS,
            json=dict(revision=2, record=dict(sender="Dev", recipient="Mira", amount_paise=1000)),
        )
        assert resolve()["budget"]["suggestions"] == []
        assert "repayments" not in resolve()["budget"]
        assert "Secret purchase" not in str(resolve())
        owner.put(share, headers=HEADERS, json={"share_budget": False})
        assert "budget" not in resolve()
        owner.put(share, headers=HEADERS, json={"share_budget": True})
        owner.delete(share, headers=HEADERS)
        assert owner.put(share, headers=HEADERS).json()["share_budget"] is False
    finally:
        owner.cookies.clear()
