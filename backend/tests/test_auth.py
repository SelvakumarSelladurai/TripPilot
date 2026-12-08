from fastapi.testclient import TestClient
from psycopg import OperationalError

from app.core.config import Settings


def test_account_requires_a_session(client: TestClient) -> None:
    response = client.get("/api/auth/me")
    assert response.status_code == 401
    assert response.headers["cache-control"] == "no-store"


def test_auth_mutations_require_the_request_header(client: TestClient) -> None:
    credentials = {"username": "traveler", "password": "a test-only password"}
    for path in ("register", "login", "logout"):
        assert client.post(f"/api/auth/{path}", json=credentials).status_code == 403


def test_invalid_account_input_does_not_echo_credentials(client: TestClient) -> None:
    response = client.post(
        "/api/auth/register",
        json={"username": "traveler", "password": "private"},
        headers={"X-TripPilot-Auth": "1"},
    )
    assert response.status_code == 422
    assert response.json() == {"detail": "Invalid account input"}


def test_login_database_outage_is_reported(client: TestClient, fake_db, monkeypatch) -> None:
    def unavailable():
        raise OperationalError("Private database exception")

    monkeypatch.setattr(fake_db, "prepare_catalog", unavailable)
    response = client.post(
        "/api/auth/login",
        json={"username": "traveler", "password": "a test-only password"},
        headers={"X-TripPilot-Auth": "1"},
    )
    assert response.status_code == 503
    assert response.json() == {"detail": "Account service unavailable"}


def test_production_and_staging_require_secure_session_cookies() -> None:
    assert Settings(
        _env_file=None, environment="production", auth_cookie_secure=False
    ).secure_session_cookie
    assert Settings(
        _env_file=None, environment="staging", auth_cookie_secure=False
    ).secure_session_cookie
