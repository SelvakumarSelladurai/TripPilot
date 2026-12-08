"""Builds the service health report."""

import logging

from app.core.config import Settings
from app.db.database import Database
from app.schemas.health import DatabaseHealth, HealthResponse

logger = logging.getLogger(__name__)


def check_database(db: Database) -> DatabaseHealth:
    try:
        latency = db.ping()
    except Exception:  # any failure means "not reachable"; the detail goes to the logs only
        logger.warning("Database health check failed", exc_info=True)
        return DatabaseHealth(status="unavailable")
    return DatabaseHealth(status="ok", latency_ms=round(latency, 2))


def build_health_report(settings: Settings, db: Database) -> HealthResponse:
    database = check_database(db)
    return HealthResponse(
        status="ok" if database.status == "ok" else "degraded",
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.environment,
        database=database,
    )
