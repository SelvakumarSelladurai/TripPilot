"""Apply versioned PostgreSQL migrations inside the caller's startup transaction."""

from hashlib import sha256
from pathlib import Path

from psycopg import Connection

MIGRATIONS_DIR = Path(__file__).with_name("migrations")


def apply_migrations(conn: Connection) -> None:
    conn.execute("""
        CREATE TABLE IF NOT EXISTS schema_migrations (
            version text PRIMARY KEY,
            checksum text NOT NULL,
            applied_at timestamptz NOT NULL DEFAULT now()
        )
    """)

    migrations = {path.name: path.read_bytes() for path in sorted(MIGRATIONS_DIR.glob("*.sql"))}
    expected = [(version, sha256(source).hexdigest()) for version, source in migrations.items()]
    applied = conn.execute(
        "SELECT version, checksum FROM schema_migrations ORDER BY version"
    ).fetchall()
    if not migrations or applied != expected[: len(applied)]:
        raise RuntimeError("Database migration history does not match the bundled SQL files")

    for version, checksum in expected[len(applied) :]:
        # Only version-controlled SQL files are executed here. Runtime values are bound below.
        conn.execute(migrations[version].decode("utf-8"))
        conn.execute(
            "INSERT INTO schema_migrations (version, checksum) VALUES (%s, %s)",
            (version, checksum),
        )
