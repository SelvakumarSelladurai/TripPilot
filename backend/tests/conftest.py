from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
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

    def ping(self) -> float:
        if not self.healthy:
            raise ConnectionError("database unreachable")
        return 1.234


@pytest.fixture
def settings() -> Settings:
    return Settings(_env_file=None, environment="test", postgres_password="unused")


@pytest.fixture
def fake_db() -> FakeDatabase:
    return FakeDatabase()


@pytest.fixture
def client(settings: Settings, fake_db: FakeDatabase) -> Iterator[TestClient]:
    app = create_app(settings=settings, database=fake_db)  # type: ignore[arg-type]
    with TestClient(app) as test_client:
        yield test_client
