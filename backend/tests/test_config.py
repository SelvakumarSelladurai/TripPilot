from psycopg.conninfo import conninfo_to_dict

from app.core.config import Settings


def test_cors_origins_parsed_from_comma_separated_env(monkeypatch) -> None:
    monkeypatch.setenv("CORS_ORIGINS", "http://localhost:5173, https://trippilot.example ,")
    settings = Settings(_env_file=None)
    assert settings.cors_origins == ["http://localhost:5173", "https://trippilot.example"]


def test_database_conninfo_escapes_password() -> None:
    settings = Settings(
        _env_file=None,
        postgres_host="db",
        postgres_password="p@ss word'quote",
        postgres_db="trippilot",
    )
    params = conninfo_to_dict(settings.database_conninfo)
    assert params["host"] == "db"
    assert params["dbname"] == "trippilot"
    assert params["password"] == "p@ss word'quote"


def test_password_is_not_exposed_in_repr() -> None:
    settings = Settings(
        _env_file=None,
        postgres_password="super-secret",
        routing_ors_api_key="ors-secret-key",
    )
    rendered = repr(settings)
    assert "super-secret" not in rendered
    assert "ors-secret-key" not in rendered
