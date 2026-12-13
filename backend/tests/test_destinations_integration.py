"""Exercise the real startup and catalog-backed APIs in a disposable PostgreSQL schema."""

import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from psycopg import OperationalError, errors
from pydantic import SecretStr

from app.core.config import Settings
from app.db import migrate, seed
from app.db.database import Database
from app.main import create_app
from app.services import buddy
from app.services.buddy_gemini import GeminiAnswer
from tests.test_destinations import EXPECTED_SLUGS

pytestmark = pytest.mark.integration


def test_all_destinations_list_and_detail(catalog_client: TestClient) -> None:
    response = catalog_client.get("/api/destinations")
    assert response.status_code == 200
    results = response.json()
    assert len(results) == 15
    assert {entry["slug"] for entry in results} == EXPECTED_SLUGS
    assert [entry["name_en"] for entry in results] == sorted(entry["name_en"] for entry in results)
    for destination in seed.load_catalog():
        expected = destination.model_dump()
        expected["aliases"] = sorted(expected["aliases"])
        response = catalog_client.get(f"/api/destinations/{destination.slug}")
        assert response.status_code == 200
        assert response.json() == expected
        if destination.state == "tamil-nadu":
            assert expected in results


def test_every_region_has_a_state_scoped_catalog(catalog_client: TestClient) -> None:
    regions = catalog_client.get("/api/destinations/states").json()
    for region in regions:
        response = catalog_client.get("/api/destinations", params={"state": region["slug"]})
        assert response.status_code == 200
        assert {entry["state"] for entry in response.json()} == {region["slug"]}

    results = catalog_client.get(
        "/api/destinations", params={"state": "kerala", "q": "Alleppey"}
    ).json()
    assert [entry["slug"] for entry in results] == ["alappuzha"]
    assert (
        catalog_client.get(
            "/api/destinations", params={"state": "karnataka", "q": "Alleppey"}
        ).json()
        == []
    )


@pytest.mark.parametrize(
    ("query", "slugs"),
    [
        ("  kOvAi ", ["coimbatore"]),
        ("MADRAS", ["chennai"]),
        ("Tanjore", ["thanjavur"]),
        ("Trichy", ["tiruchirappalli"]),
        ("Udhagamandalam", ["ooty"]),
        ("Tuticorin", ["thoothukudi"]),
        ("\tCape  \t Comorin\n ", ["kanyakumari"]),
        ("மதுரை", ["madurai"]),
        ("Mamall", ["mahabalipuram"]),
        ("puram", ["kanchipuram", "mahabalipuram"]),
        ("TIRUCHIRAPPALLI", ["tiruchirappalli"]),
        ("unknown", []),
        ("%_", []),
    ],
)
def test_search(catalog_client: TestClient, query: str, slugs: list[str]) -> None:
    response = catalog_client.get("/api/destinations", params={"q": query})
    assert response.status_code == 200
    assert [destination["slug"] for destination in response.json()] == slugs


def test_nationwide_search_covers_all_regions_and_aliases(catalog_client: TestClient) -> None:
    all_response = catalog_client.get("/api/destinations", params={"state": "all"})
    assert all_response.status_code == 200
    all_results = all_response.json()
    expected_catalog = seed.load_catalog()
    assert len(all_results) == len(expected_catalog)
    assert {entry["state"] for entry in all_results} == {entry.state for entry in expected_catalog}
    assert [entry["name_en"] for entry in all_results] == sorted(
        entry["name_en"] for entry in all_results
    )

    for query, expected_slugs in [
        ("  kOvAi ", ["coimbatore"]),
        ("Trichy", ["tiruchirappalli"]),
        ("MADRAS", ["chennai"]),
        ("Alleppey", ["alappuzha"]),
        ("Vizag", ["visakhapatnam"]),
        ("  Panjim  ", ["panaji"]),
        ("unknown-place", []),
    ]:
        response = catalog_client.get("/api/destinations", params={"state": "all", "q": query})
        assert response.status_code == 200
        assert [entry["slug"] for entry in response.json()] == expected_slugs


def test_unknown_destination_returns_404(catalog_client: TestClient) -> None:
    response = catalog_client.get("/api/destinations/unknown")
    assert response.status_code == 404
    assert response.json() == {"detail": "Destination not found"}


def test_invalid_destination_requests(catalog_client: TestClient) -> None:
    assert catalog_client.get("/api/destinations/?q=").status_code == 422
    assert catalog_client.get("/api/destinations/UNKNOWN").status_code == 422


def test_concurrent_and_repeated_startups_keep_exact_catalog(
    catalog_client: TestClient, catalog_settings: Settings
) -> None:
    before = catalog_client.get("/api/destinations").json()

    def start_application() -> None:
        with TestClient(create_app(catalog_settings)) as client:
            assert client.get("/api/destinations").json() == before

    with ThreadPoolExecutor(max_workers=2) as executor:
        list(executor.map(lambda _: start_application(), range(2)))

    with catalog_client.app.state.db.connection() as conn:
        assert conn.execute("SELECT count(*) FROM destinations").fetchone() == (
            len(seed.load_catalog()),
        )
        assert conn.execute(
            "SELECT version FROM schema_migrations ORDER BY version"
        ).fetchall() == [
            ("0001_destinations.sql",),
            ("0002_accounts.sql",),
            ("0003_destination_states.sql",),
            ("0004_saved_destinations.sql",),
            ("0005_trip_planner.sql",),
            ("0006_trip_sharing.sql",),
            ("0007_buddy_conversations.sql",),
            ("0008_trip_details_checklists.sql",),
            ("0009_trip_collaborators.sql",),
            ("0010_trip_transport.sql",),
            ("0011_trip_transport_optional_fare.sql",),
            ("0012_trip_schedules.sql",),
            ("0013_trip_expenses.sql",),
            ("0014_trip_splits.sql",),
            ("0015_trip_budget_sharing.sql",),
        ]


def test_failed_seed_rolls_back_all_changes(
    catalog_client: TestClient, catalog_settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    before = catalog_client.get("/api/destinations").json()
    catalog = seed.load_catalog()
    catalog[0].description = "This update must be rolled back."
    catalog[0].aliases.append(catalog[1].aliases[0].swapcase())
    monkeypatch.setattr(seed, "load_catalog", lambda: catalog)

    with pytest.raises(errors.UniqueViolation), TestClient(create_app(catalog_settings)):
        pytest.fail("Startup should reject the duplicate alias")

    assert catalog_client.get("/api/destinations").json() == before


def test_applies_pending_migrations_once_and_rejects_edited_files(
    catalog_client: TestClient, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    originals = list(migrate.MIGRATIONS_DIR.glob("*.sql"))
    for original in originals:
        (tmp_path / original.name).write_bytes(original.read_bytes())
    new_migration = tmp_path / f"{len(originals) + 1:04d}_example.sql"
    new_migration.write_text("CREATE TABLE example (id integer PRIMARY KEY);", encoding="utf-8")
    monkeypatch.setattr(migrate, "MIGRATIONS_DIR", tmp_path)

    with catalog_client.app.state.db.connection() as conn, conn.transaction(force_rollback=True):
        migrate.apply_migrations(conn)
        migrate.apply_migrations(conn)
        assert conn.execute("SELECT count(*) FROM example").fetchone() == (0,)
        assert conn.execute("SELECT count(*) FROM schema_migrations").fetchone() == (
            len(originals) + 1,
        )

        new_migration.write_text("SELECT 1;", encoding="utf-8")
        with pytest.raises(RuntimeError, match="migration history"):
            migrate.apply_migrations(conn)


def test_catalog_initialization_retries_after_startup_connection_failure(
    catalog_settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    db = Database(catalog_settings)
    prepare_catalog = db.prepare_catalog

    def unavailable_once() -> None:
        monkeypatch.setattr(db, "prepare_catalog", prepare_catalog)
        raise OperationalError("PostgreSQL temporarily unavailable")

    monkeypatch.setattr(db, "prepare_catalog", unavailable_once)
    with TestClient(create_app(catalog_settings, database=db)) as client:
        assert client.get("/api/health/live").status_code == 200
        response = client.get("/api/destinations")
        assert response.status_code == 200
        assert len(response.json()) == 15


def test_postgresql_enforces_catalog_constraints(catalog_client: TestClient) -> None:
    db = catalog_client.app.state.db
    with db.connection() as conn:
        destination_id, slug = conn.execute("SELECT id, slug FROM destinations LIMIT 1").fetchone()

    cases = [
        (
            errors.CheckViolation,
            "UPDATE destinations SET slug = %s WHERE id = %s",
            ("Bad Slug", destination_id),
        ),
        (
            errors.UniqueViolation,
            "UPDATE destinations SET slug = %s WHERE id <> %s",
            (slug, destination_id),
        ),
        (
            errors.UniqueViolation,
            "INSERT INTO destination_aliases VALUES (%s, %s)",
            (destination_id, "  cAPE\t COmorin "),
        ),
        (
            errors.ForeignKeyViolation,
            "INSERT INTO destination_aliases VALUES (%s, %s)",
            (-1, "No place"),
        ),
        (
            errors.CheckViolation,
            "INSERT INTO destination_aliases VALUES (%s, %s)",
            (destination_id, "\t "),
        ),
        (
            errors.CheckViolation,
            "INSERT INTO destination_highlights VALUES (%s, %s, %s, %s)",
            (destination_id, "not_a_category", 1, "Some content"),
        ),
        (
            errors.CheckViolation,
            "INSERT INTO destination_highlights VALUES (%s, %s, %s, %s)",
            (destination_id, "festivals", 0, "Some content"),
        ),
        (
            errors.UniqueViolation,
            "INSERT INTO destination_highlights VALUES (%s, %s, %s, %s)",
            (destination_id, "festivals", 1, "Some content"),
        ),
        (
            errors.ForeignKeyViolation,
            "INSERT INTO destination_highlights VALUES (%s, %s, %s, %s)",
            (-1, "festivals", 1, "Some content"),
        ),
    ]

    for error, statement, params in cases:
        with pytest.raises(error), db.connection() as conn:
            conn.execute(statement, params)

    with db.connection() as conn, conn.transaction(force_rollback=True):
        conn.execute("DELETE FROM destinations WHERE id = %s", (destination_id,))
        assert conn.execute(
            "SELECT count(*) FROM destination_aliases WHERE destination_id = %s", (destination_id,)
        ).fetchone() == (0,)
        assert conn.execute(
            "SELECT count(*) FROM destination_highlights WHERE destination_id = %s",
            (destination_id,),
        ).fetchone() == (0,)


def test_buddy_reads_guide_from_postgresql(catalog_client: TestClient) -> None:
    detail = catalog_client.get("/api/destinations/tiruchirappalli").json()
    response = catalog_client.post("/api/buddy/chat", json={"message": "Temples in Trichy?"})
    assert response.status_code == 200
    assert response.json()["guides"] == [
        {
            "slug": "tiruchirappalli",
            "name": detail["name_en"],
            "sections": [
                {
                    "title": "Temples and heritage",
                    "items": detail["highlights"]["temples_and_heritage"][:3],
                }
            ],
        }
    ]


def test_buddy_retrieves_postgresql_sections_before_synthesis(
    catalog_client: TestClient, catalog_settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    detail = catalog_client.get("/api/destinations/tiruchirappalli").json()
    monkeypatch.setattr(catalog_settings, "buddy_gemini_enabled", True)
    monkeypatch.setattr(catalog_settings, "gemini_api_key", SecretStr("mock-key"))

    async def synthesize(**kwargs) -> GeminiAnswer:
        assert json.loads(kwargs["context_json"]) == [
            {
                "id": 1,
                "slug": detail["slug"],
                "name_en": detail["name_en"],
                "name_ta": detail["name_ta"],
                "title": "Local food",
                "items": detail["highlights"]["local_food"][:3],
            }
        ]
        return GeminiAnswer(status="answered", message="Try temple prasadam.", source_ids=[1])

    monkeypatch.setattr(buddy, "synthesize", synthesize)
    response = catalog_client.post(
        "/api/buddy/chat",
        json={"message": "What about food?", "previous_destination_slug": detail["slug"]},
    )
    assert response.status_code == 200
    assert response.json()["message"] == "Try temple prasadam."
    assert response.json()["guides"][0]["slug"] == detail["slug"]
