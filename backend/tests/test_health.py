from fastapi.testclient import TestClient

from tests.conftest import FakeDatabase


def test_health_ok_when_database_reachable(client: TestClient) -> None:
    response = client.get("/api/health")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["service"] == "TripPilot API"
    assert body["environment"] == "test"
    assert body["database"] == {"status": "ok", "latency_ms": 1.23}


def test_health_degraded_when_database_unreachable(
    client: TestClient, fake_db: FakeDatabase
) -> None:
    fake_db.healthy = False

    response = client.get("/api/health")

    assert response.status_code == 503
    body = response.json()
    assert body["status"] == "degraded"
    assert body["database"] == {"status": "unavailable", "latency_ms": None}


def test_liveness_does_not_touch_database(client: TestClient, fake_db: FakeDatabase) -> None:
    fake_db.healthy = False

    response = client.get("/api/health/live")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_lifespan_opens_and_closes_database(client: TestClient, fake_db: FakeDatabase) -> None:
    assert fake_db.opened
    client.__exit__(None, None, None)
    assert fake_db.closed
