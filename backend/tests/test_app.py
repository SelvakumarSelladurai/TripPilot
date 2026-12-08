from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from tests.conftest import FakeDatabase


def test_docs_and_openapi_served_under_api_prefix(client: TestClient) -> None:
    assert client.get("/api/docs").status_code == 200
    schema = client.get("/api/openapi.json").json()
    assert schema["info"]["title"] == "TripPilot API"
    assert "/api/health" in schema["paths"]


def test_docs_can_be_disabled(settings: Settings) -> None:
    settings = settings.model_copy(update={"enable_api_docs": False})
    with TestClient(create_app(settings=settings, database=FakeDatabase())) as client:  # type: ignore[arg-type]
        assert client.get("/api/docs").status_code == 404
        assert client.get("/api/openapi.json").status_code == 404


def test_unknown_route_returns_404(client: TestClient) -> None:
    assert client.get("/api/does-not-exist").status_code == 404
