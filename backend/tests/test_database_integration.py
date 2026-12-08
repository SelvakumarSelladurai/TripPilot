"""Runs against a real PostgreSQL configured through POSTGRES_* env vars; skipped if none is up."""

import pytest

from app.core.config import Settings
from app.db.database import Database

pytestmark = pytest.mark.integration


@pytest.fixture(scope="module")
def database() -> Database:
    db = Database(Settings(db_connect_timeout_seconds=2))
    db.open()
    try:
        db.ping()
    except Exception as exc:  # noqa: BLE001
        db.close()
        pytest.skip(f"PostgreSQL not reachable: {exc.__class__.__name__}")
    yield db
    db.close()


def test_ping_round_trip(database: Database) -> None:
    assert database.ping() >= 0


def test_server_version_query(database: Database) -> None:
    with database.connection() as conn:
        row = conn.execute("SHOW server_version").fetchone()
    assert row is not None and row[0]
