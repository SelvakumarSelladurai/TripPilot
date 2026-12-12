from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Query, Request, status
from fastapi.responses import JSONResponse
from pydantic import AfterValidator

from app.api.deps import DatabaseDep
from app.core.regions import ALL_STATES, DEFAULT_STATE, REGIONS, validate_state_filter
from app.schemas.destinations import (
    SLUG_MAX_LENGTH,
    SLUG_PATTERN,
    DestinationError,
    DestinationRegion,
    DestinationResponse,
)
from app.services import destinations as service

router = APIRouter(
    prefix="/destinations",
    tags=["destinations"],
    responses={503: {"model": DestinationError, "description": "Destination catalog unavailable"}},
)

SearchTerm = Annotated[
    str,
    Query(
        min_length=1,
        max_length=100,
        description="Case-insensitive substring of an English or Tamil name, slug, or alias. "
        "Extra whitespace is ignored.",
        examples=["Kovai", "Cape Comorin"],
    ),
    AfterValidator(service.normalize_search_query),
]
DestinationSlug = Annotated[
    str,
    Path(
        pattern=SLUG_PATTERN, max_length=SLUG_MAX_LENGTH, description="Canonical destination slug."
    ),
]
StateFilter = Annotated[
    str,
    Query(
        max_length=SLUG_MAX_LENGTH,
        description="State or union territory slug, or 'all' to search across all regions.",
    ),
    AfterValidator(validate_state_filter),
]


def catalog_unavailable(
    request: Request, exc: service.DestinationCatalogUnavailable
) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content=DestinationError(detail="Destination catalog unavailable").model_dump(),
    )


@router.get(
    "",
    summary="List or search destinations",
    description="Returns destinations in English-name order. Defaults to Tamil Nadu; pass "
    "state=all to list or search across all Indian states and union territories. A search with "
    "no matches returns an empty list.",
)
def list_destinations(
    db: DatabaseDep, q: SearchTerm | None = None, state: StateFilter = DEFAULT_STATE
) -> list[DestinationResponse]:
    return service.list_destinations(db, query=q, state=None if state == ALL_STATES else state)


@router.get("/states", summary="List Indian states and union territories")
def list_states() -> tuple[DestinationRegion, ...]:
    return REGIONS


@router.get(
    "/{slug}",
    summary="Get a destination by slug",
    responses={404: {"model": DestinationError, "description": "Destination not found"}},
)
def get_destination(slug: DestinationSlug, db: DatabaseDep) -> DestinationResponse:
    destination = service.get_destination(db, slug)
    if destination is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Destination not found")
    return destination
