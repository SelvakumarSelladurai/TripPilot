from hashlib import sha256

import pytest
from fastapi.testclient import TestClient

pytestmark = pytest.mark.integration
HEADERS = {"X-TripPilot-Auth": "1"}
COOKIE = "trippilot_session"


def test_register_sign_in_rotate_and_revoke(catalog_client: TestClient) -> None:
    credentials = {"username": "Traveler_One", "password": "long test-only passphrase"}
    register = catalog_client.post("/api/auth/register", json=credentials, headers=HEADERS)
    assert register.status_code == 201
    assert register.json() == {"username": "traveler_one"}
    assert "set-cookie" not in register.headers
    duplicate = catalog_client.post(
        "/api/auth/register",
        json={**credentials, "username": credentials["username"].lower()},
        headers=HEADERS,
    )
    assert duplicate.status_code == 409

    for invalid in ({"username": "missing"}, {"password": "wrong"}):
        failed = catalog_client.post(
            "/api/auth/login", json={**credentials, **invalid}, headers=HEADERS
        )
        assert failed.status_code == 401
        assert failed.json() == {"detail": "Invalid username or password"}

    login = catalog_client.post("/api/auth/login", json=credentials, headers=HEADERS)
    assert login.status_code == 200
    cookie_attributes = login.headers["set-cookie"].lower()
    assert all(term in cookie_attributes for term in ("httponly", "samesite=strict", "path=/api"))
    assert catalog_client.get("/api/auth/me").json() == {"username": "traveler_one"}
    first_token = login.cookies[COOKIE]
    with catalog_client.app.state.db.connection() as conn:
        (password_hash,) = conn.execute(
            "SELECT password_hash FROM accounts WHERE username = %s", ("traveler_one",)
        ).fetchone()
        assert password_hash.startswith("$argon2id$")
        assert credentials["password"] not in password_hash
        assert conn.execute("SELECT token_digest FROM account_sessions").fetchone() == (
            sha256(first_token.encode("ascii")).digest(),
        )

    rotated = catalog_client.post("/api/auth/login", json=credentials, headers=HEADERS)
    assert rotated.status_code == 200
    second_token = rotated.cookies[COOKIE]
    assert first_token != second_token
    response = catalog_client.get("/api/auth/me", headers={"Cookie": f"{COOKIE}={first_token}"})
    assert response.status_code == 401

    logout = catalog_client.post("/api/auth/logout", headers=HEADERS)
    assert logout.status_code == 204
    assert "Max-Age=0" in logout.headers["set-cookie"]
    assert catalog_client.get("/api/auth/me").status_code == 401
    assert (
        catalog_client.get(
            "/api/auth/me", headers={"Cookie": f"{COOKIE}={second_token}"}
        ).status_code
        == 401
    )


def test_expired_sessions_are_rejected(catalog_client: TestClient) -> None:
    credentials = {"username": "expired_traveler", "password": "long test-only passphrase"}
    assert (
        catalog_client.post("/api/auth/register", json=credentials, headers=HEADERS).status_code
        == 201
    )
    assert (
        catalog_client.post("/api/auth/login", json=credentials, headers=HEADERS).status_code == 200
    )
    with catalog_client.app.state.db.connection() as conn:
        conn.execute("UPDATE account_sessions SET expires_at = now() - interval '1 second'")
    assert catalog_client.get("/api/auth/me").status_code == 401
    catalog_client.cookies.clear()
