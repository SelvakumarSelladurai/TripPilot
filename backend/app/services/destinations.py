"""Destination lookup and search."""

import logging

from psycopg import OperationalError

from app.core.regions import DEFAULT_STATE
from app.db.database import Database
from app.repositories.destinations import find_destinations
from app.schemas.destinations import DestinationResponse

logger = logging.getLogger(__name__)


class DestinationCatalogUnavailable(Exception):
    """A PostgreSQL connection could not be used to read destinations."""


def normalize_search_query(value: str) -> str:
    query = " ".join(value.split())
    if not query or "\x00" in query:
        raise ValueError("Search term must contain non-whitespace text and no NUL characters")
    return query


def list_destinations(
    db: Database,
    *,
    query: str | None = None,
    slug: str | None = None,
    state: str | None = DEFAULT_STATE,
) -> list[DestinationResponse]:
    try:
        rows = find_destinations(db, query=query, slug=slug, state=state)
    except OperationalError as exc:
        logger.warning("Destination catalog query failed", exc_info=True)
        raise DestinationCatalogUnavailable from exc
    return [DestinationResponse.model_validate(row) for row in rows]


def get_destination(db: Database, slug: str) -> DestinationResponse | None:
    matches = list_destinations(db, slug=slug, state=None)
    return matches[0] if matches else None
