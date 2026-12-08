"""PostgreSQL connection pool and connectivity check."""

import logging
import time
from collections.abc import Iterator
from contextlib import contextmanager

import psycopg
from psycopg_pool import ConnectionPool

from app.core.config import Settings

logger = logging.getLogger(__name__)


class Database:
    """Owns the process-wide connection pool.

    The pool opens without waiting for PostgreSQL, so the API still starts (and reports itself
    degraded through /api/health) while the database is unavailable.
    """

    def __init__(self, settings: Settings) -> None:
        self._timeout = float(settings.db_connect_timeout_seconds)
        self._pool = ConnectionPool(
            conninfo=settings.database_conninfo,
            min_size=settings.db_pool_min_size,
            max_size=settings.db_pool_max_size,
            open=False,
            name="trippilot",
            # Validate each connection on checkout so a DB restart never hands out a dead one.
            check=ConnectionPool.check_connection,
        )

    def open(self) -> None:
        self._pool.open(wait=False)

    def close(self) -> None:
        self._pool.close()

    @contextmanager
    def connection(self) -> Iterator[psycopg.Connection]:
        with self._pool.connection(timeout=self._timeout) as conn:
            yield conn

    def ping(self) -> float:
        """Run ``SELECT 1`` and return the round trip in milliseconds. Raises on failure."""
        started = time.perf_counter()
        with self.connection() as conn:
            conn.execute("SELECT 1").fetchone()
        return (time.perf_counter() - started) * 1000
