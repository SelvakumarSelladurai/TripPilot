from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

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
