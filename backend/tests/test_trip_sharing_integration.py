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
        assert private.json() == {"token": None}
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
            assert owner.get(share).json() == {"token": token}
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
            assert owner.get(share).json() == {"token": None}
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
