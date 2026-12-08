from collections.abc import Iterator
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from psycopg import sql

from app.core.config import Settings
from app.db.database import Database
from app.main import create_app


class FakeDatabase:
    """Stands in for app.db.database.Database so unit tests need no PostgreSQL."""

    def __init__(self, healthy: bool = True) -> None:
        self.healthy = healthy
        self.opened = False
        self.closed = False

    def open(self) -> None:
        self.opened = True

    def close(self) -> None:
        self.closed = True

    def prepare_catalog(self) -> None:
        pass

    def ping(self) -> float:
        if not self.healthy:
            raise ConnectionError("database unreachable")
        return 1.234


@pytest.fixture(scope="module")
def database() -> Iterator[Database]:
    db = Database(Settings(db_connect_timeout_seconds=2))
    db.open()
    try:
        db.ping()
    except Exception as exc:  # noqa: BLE001
        db.close()
        pytest.skip(f"PostgreSQL not reachable: {exc.__class__.__name__}")
    try:
        yield db
    finally:
        db.close()


@pytest.fixture(scope="module")
def catalog_settings(database: Database) -> Iterator[Settings]:
    schema = f"test_trippilot_{uuid4().hex}"
    with database.connection() as conn:
        conn.execute(sql.SQL("CREATE SCHEMA {}").format(sql.Identifier(schema)))
    try:
        with pytest.MonkeyPatch.context() as patch:
            patch.setenv("PGOPTIONS", f"-c search_path={schema}")
            yield Settings(
                environment="test", db_connect_timeout_seconds=2, buddy_gemini_enabled=False
            )
    finally:
        with database.connection() as conn:
            conn.execute(sql.SQL("DROP SCHEMA {} CASCADE").format(sql.Identifier(schema)))


@pytest.fixture(scope="module")
def catalog_client(catalog_settings: Settings) -> Iterator[TestClient]:
    with TestClient(create_app(catalog_settings)) as client:
        yield client


@pytest.fixture
def settings() -> Settings:
    return Settings(
        _env_file=None, environment="test", postgres_password="unused", buddy_gemini_enabled=False
    )


@pytest.fixture
def fake_db() -> FakeDatabase:
    return FakeDatabase()


@pytest.fixture
def client(settings: Settings, fake_db: FakeDatabase) -> Iterator[TestClient]:
    app = create_app(settings=settings, database=fake_db)  # type: ignore[arg-type]
    with TestClient(app) as test_client:
        yield test_client
