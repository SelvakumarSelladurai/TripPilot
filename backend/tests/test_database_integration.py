"""Runs against a real PostgreSQL configured through POSTGRES_* env vars; skipped if none is up."""

import pytest

from app.db.database import Database

pytestmark = pytest.mark.integration


def test_ping_round_trip(database: Database) -> None:
    assert database.ping() >= 0


def test_server_version_query(database: Database) -> None:
    with database.connection() as conn:
        row = conn.execute("SHOW server_version").fetchone()
    assert row is not None and row[0]
