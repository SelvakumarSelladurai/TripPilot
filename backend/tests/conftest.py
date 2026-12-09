import asyncio
from collections.abc import Iterator
from uuid import uuid4

import httpx2
import pytest
from fastapi.testclient import TestClient
from psycopg import sql
from pydantic import SecretStr

from app.core.config import Settings
from app.db.database import Database
from app.main import create_app
from app.services import buddy_gemini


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


@pytest.fixture
def gemini(settings: Settings, monkeypatch: pytest.MonkeyPatch):
    settings.buddy_gemini_enabled = True
    settings.gemini_api_key = SecretStr("test-gemini-key")
    settings.buddy_gemini_model = "test-gemini-model"
    real_client = buddy_gemini.genai.Client
    requests: list[httpx2.Request] = []

    def install(*, text: str = "", status: int = 200, delay: float = 0, finish: str = "STOP"):
        async def respond(request: httpx2.Request) -> httpx2.Response:
            requests.append(request)
            if delay:
                await asyncio.sleep(delay)
            if status != 200:
                return httpx2.Response(
                    status, json={"error": {"code": status, "message": "private provider details"}}
                )
            return httpx2.Response(
                200,
                json={
                    "candidates": [
                        {
                            "finishReason": finish,
                            "content": {"role": "model", "parts": [{"text": text}]},
                        }
                    ]
                },
            )

        def make_client(**kwargs):
            kwargs["http_options"].async_client_args = {"transport": httpx2.MockTransport(respond)}
            return real_client(**kwargs)

        monkeypatch.setattr(buddy_gemini.genai, "Client", make_client)
        return requests

    return install
