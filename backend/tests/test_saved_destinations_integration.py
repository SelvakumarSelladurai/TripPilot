from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app

pytestmark = pytest.mark.integration
HEADERS = {"X-TripPilot-Auth": "1"}
SAVED = "/api/saved-destinations"
PASSWORD = "long test-only passphrase"


def register_and_sign_in(client: TestClient, username: str) -> None:
    credentials = {"username": username, "password": PASSWORD}
    assert client.post("/api/auth/register", json=credentials, headers=HEADERS).status_code == 201
    assert client.post("/api/auth/login", json=credentials, headers=HEADERS).status_code == 200


def test_bookmarks_require_a_session_and_mutation_header(catalog_client: TestClient) -> None:
    for method, path in (("GET", SAVED), ("PUT", f"{SAVED}/ooty"), ("DELETE", f"{SAVED}/ooty")):
        response = catalog_client.request(method, path, headers=HEADERS)
        assert response.status_code == 401
        assert response.headers["cache-control"] == "no-store"

    register_and_sign_in(catalog_client, "bookmark_headers")
    try:
        for method in ("PUT", "DELETE"):
            assert catalog_client.request(method, f"{SAVED}/ooty").status_code == 403
        response = catalog_client.put(f"{SAVED}/UNKNOWN", headers=HEADERS)
        assert response.status_code == 422
        assert response.headers["cache-control"] == "no-store"
        assert catalog_client.put(f"{SAVED}/unknown", headers=HEADERS).status_code == 404
    finally:
        catalog_client.cookies.clear()


def test_bookmarks_persist_across_sessions_and_are_scoped_to_the_account(
    catalog_client: TestClient, catalog_settings: Settings
) -> None:
    register_and_sign_in(catalog_client, "bookmark_owner")
    with TestClient(create_app(catalog_settings)) as other:
        register_and_sign_in(other, "bookmark_other")
        try:
            with ThreadPoolExecutor(max_workers=2) as executor:
                repeated = list(
                    executor.map(
                        lambda _: catalog_client.put(f"{SAVED}/ooty", headers=HEADERS),
                        range(2),
                    )
                )
            assert all(response.status_code == 204 for response in repeated)
            assert catalog_client.put(f"{SAVED}/new-delhi", headers=HEADERS).status_code == 204

            saved = catalog_client.get(SAVED)
            assert saved.headers["cache-control"] == "no-store"
            assert [(item["slug"], item["state"]) for item in saved.json()] == [
                ("new-delhi", "delhi"),
                ("ooty", "tamil-nadu"),
            ]
            assert other.get(SAVED).json() == []
            assert other.delete(f"{SAVED}/ooty", headers=HEADERS).status_code == 204
            assert other.put(f"{SAVED}/new-delhi", headers=HEADERS).status_code == 204

            assert catalog_client.post("/api/auth/logout", headers=HEADERS).status_code == 204
            assert catalog_client.get(SAVED).status_code == 401
            assert (
                catalog_client.post(
                    "/api/auth/login",
                    json={"username": "bookmark_owner", "password": PASSWORD},
                    headers=HEADERS,
                ).status_code
                == 200
            )
            saved = catalog_client.get(SAVED)
            assert [item["slug"] for item in saved.json()] == ["new-delhi", "ooty"]

            for _ in range(2):
                response = catalog_client.delete(f"{SAVED}/new-delhi", headers=HEADERS)
                assert response.status_code == 204
            assert [item["slug"] for item in catalog_client.get(SAVED).json()] == ["ooty"]
            assert [item["slug"] for item in other.get(SAVED).json()] == ["new-delhi"]
        finally:
            catalog_client.cookies.clear()
