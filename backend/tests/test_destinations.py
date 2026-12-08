import pytest
from fastapi.testclient import TestClient
from psycopg import OperationalError

from app.db.seed import load_catalog
from app.services.destinations import normalize_search_query
from tests.conftest import FakeDatabase

EXPECTED_SLUGS = {
    "madurai",
    "ooty",
    "chennai",
    "kodaikanal",
    "kanyakumari",
    "thanjavur",
    "coimbatore",
    "mahabalipuram",
    "rameswaram",
    "kanchipuram",
    "tiruchirappalli",
    "velankanni",
    "palani",
    "yercaud",
    "thoothukudi",
}


def test_bundled_catalog_has_all_required_destinations() -> None:
    catalog = load_catalog()
    assert len(catalog) == 15
    assert {entry.slug for entry in catalog} == EXPECTED_SLUGS
    for entry in catalog:
        assert any("\u0b80" <= character <= "\u0bff" for character in entry.name_ta)


def test_normalize_search_query_collapses_unicode_whitespace() -> None:
    assert normalize_search_query("\u2003Cape\t\n Comorin  ") == "Cape Comorin"


@pytest.mark.parametrize("query", ["", " \t\n", "a" * 101, "Madurai\x00"])
def test_invalid_search_returns_422(client: TestClient, query: str) -> None:
    response = client.get("/api/destinations", params={"q": query})
    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["query", "q"]


@pytest.mark.parametrize("slug", ["Madurai", "madurai_", "madurai--town", "a" * 101])
def test_invalid_slug_returns_422(client: TestClient, slug: str) -> None:
    response = client.get(f"/api/destinations/{slug}")
    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["path", "slug"]


@pytest.mark.parametrize("path", ["/api/destinations", "/api/destinations/madurai"])
def test_destination_database_outage_returns_503(
    client: TestClient, fake_db: FakeDatabase, monkeypatch: pytest.MonkeyPatch, path: str
) -> None:
    def unavailable() -> None:
        raise OperationalError("Internal database error")

    monkeypatch.setattr(fake_db, "prepare_catalog", unavailable)
    response = client.get(path)
    assert response.status_code == 503
    assert response.json() == {"detail": "Destination catalog unavailable"}
    assert client.get("/api/health/live").status_code == 200


def test_destination_openapi_documents_search_and_errors(client: TestClient) -> None:
    paths = client.get("/api/openapi.json").json()["paths"]
    listing = paths["/api/destinations"]["get"]
    assert listing["parameters"][0]["name"] == "q"
    assert set(listing["responses"]) == {"200", "422", "503"}
    detail = paths["/api/destinations/{slug}"]["get"]
    assert set(detail["responses"]) == {"200", "404", "422", "503"}
