"""Centralised application settings, loaded from environment variables (and an optional .env)."""

from functools import lru_cache
from typing import Annotated, Literal

from psycopg.conninfo import make_conninfo
from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

Environment = Literal["development", "test", "staging", "production"]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # Application
    app_name: str = "TripPilot API"
    app_version: str = "0.1.0"
    environment: Environment = "development"
    log_level: str = "INFO"
    api_prefix: str = "/api"
    enable_api_docs: bool = True
    cors_origins: Annotated[list[str], NoDecode] = Field(default_factory=list)

    # PostgreSQL
    postgres_host: str = "localhost"
    postgres_port: int = 5432
    postgres_db: str = "trippilot"
    postgres_user: str = "trippilot"
    postgres_password: SecretStr = SecretStr("")
    db_pool_min_size: int = Field(default=1, ge=0)
    db_pool_max_size: int = Field(default=10, ge=1)
    db_connect_timeout_seconds: int = Field(default=5, ge=1)

    # Travel Buddy synthesis
    buddy_gemini_enabled: bool = False
    gemini_api_key: SecretStr = SecretStr("")
    buddy_gemini_model: str = Field(default="gemini-3.5-flash-lite", min_length=1)
    buddy_gemini_timeout_seconds: float = Field(default=8, gt=0, le=30)
    buddy_gemini_max_context_sections: int = Field(default=12, ge=1, le=40)
    buddy_gemini_max_context_chars: int = Field(default=6000, ge=1, le=20000)

    # Road routing (OpenRouteService)
    routing_ors_enabled: bool = False
    routing_ors_api_key: SecretStr = SecretStr("")
    routing_ors_base_url: str = Field(
        default="https://api.heigit.org/openrouteservice", min_length=1
    )
    routing_ors_timeout_seconds: float = Field(default=8, gt=0, le=30)

    # Accounts
    auth_session_seconds: int = Field(default=604800, ge=60, le=2592000)
    auth_cookie_secure: bool = False

    @property
    def secure_session_cookie(self) -> bool:
        return self.auth_cookie_secure or self.environment in ("staging", "production")

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_csv(cls, value: object) -> object:
        """Accept a comma-separated string (the natural form for an env var)."""
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        return value

    @property
    def database_conninfo(self) -> str:
        """libpq connection string; values are escaped by psycopg, so any password is safe."""
        return make_conninfo(
            host=self.postgres_host,
            port=self.postgres_port,
            dbname=self.postgres_db,
            user=self.postgres_user,
            password=self.postgres_password.get_secret_value(),
            connect_timeout=self.db_connect_timeout_seconds,
            application_name="trippilot-api",
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()
