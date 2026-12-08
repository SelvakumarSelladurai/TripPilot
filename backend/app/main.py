"""FastAPI application factory and ASGI entry point (``uvicorn app.main:app``)."""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from psycopg import OperationalError

from app.api.router import api_router
from app.api.routes.destinations import catalog_unavailable
from app.core.config import Settings, get_settings
from app.core.logging import configure_logging
from app.db.database import Database
from app.services.destinations import DestinationCatalogUnavailable

logger = logging.getLogger("trippilot")


def create_app(settings: Settings | None = None, database: Database | None = None) -> FastAPI:
    settings = settings or get_settings()
    configure_logging(settings.log_level)
    db = database or Database(settings)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        db.open()
        try:
            try:
                db.prepare_catalog()
            except OperationalError:
                logger.warning("Destination catalog preparation deferred", exc_info=True)
            logger.info(
                "%s %s started (%s)", settings.app_name, settings.app_version, settings.environment
            )
            yield
        finally:
            db.close()

    docs = settings.enable_api_docs
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description="TripPilot — AI Travel Companion API.",
        lifespan=lifespan,
        docs_url=f"{settings.api_prefix}/docs" if docs else None,
        redoc_url=f"{settings.api_prefix}/redoc" if docs else None,
        openapi_url=f"{settings.api_prefix}/openapi.json" if docs else None,
    )
    app.state.settings = settings
    app.state.db = db
    app.add_exception_handler(DestinationCatalogUnavailable, catalog_unavailable)

    if settings.cors_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.cors_origins,
            allow_credentials=True,
            allow_methods=["*"],
            allow_headers=["*"],
        )

    app.include_router(api_router, prefix=settings.api_prefix)
    return app


app = create_app()
