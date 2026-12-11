from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response

from app.api.account_access import AccountRoute, CurrentAccountDep, require_auth_header
from app.api.deps import DatabaseDep, SettingsDep
from app.schemas.trip_drafts import TripDraft, TripDraftNeedsInput, TripDraftRequest
from app.schemas.trip_routes import TripRoadRoute
from app.schemas.trips import (
    TripCreate,
    TripDetail,
    TripShare,
    TripShareUpdate,
    TripSummary,
    TripUpdate,
)
from app.services import trips as service
from app.services.destinations import DestinationCatalogUnavailable
from app.services.routing import compute_trip_route
from app.services.trip_drafts import draft_trip

router = APIRouter(prefix="/trips", tags=["trips"], route_class=AccountRoute)


@router.get("", summary="List the signed-in account’s trips")
def list_trips(db: DatabaseDep, account: CurrentAccountDep) -> list[TripSummary]:
    return service.list_trips(db, account.id)


@router.post(
    "/draft",
    summary="Draft an editable trip from catalog destinations",
    dependencies=[Depends(require_auth_header)],
)
async def generate_trip_draft(
    request: TripDraftRequest, db: DatabaseDep, account: CurrentAccountDep, settings: SettingsDep
) -> TripDraft | TripDraftNeedsInput:
    try:
        return await draft_trip(db, account.id, request, settings)
    except DestinationCatalogUnavailable:
        raise HTTPException(503, "Destination catalog unavailable") from None


@router.post(
    "", status_code=201, summary="Create a trip", dependencies=[Depends(require_auth_header)]
)
def create_trip(trip: TripCreate, db: DatabaseDep, account: CurrentAccountDep) -> TripSummary:
    created = service.create_trip(db, account.id, trip)
    if created is None:
        raise HTTPException(422, "A destination does not exist in the catalog")
    return created


@router.get("/{trip_id}", summary="Get a trip and its itinerary")
def get_trip(trip_id: UUID, db: DatabaseDep, account: CurrentAccountDep) -> TripDetail:
    trip = service.get_trip(db, account.id, trip_id)
    if trip is None:
        raise HTTPException(404, "Trip not found")
    return trip


@router.get("/{trip_id}/route", summary="Get road route estimates for a trip itinerary")
async def get_trip_route(
    trip_id: UUID,
    db: DatabaseDep,
    account: CurrentAccountDep,
    settings: SettingsDep,
    day: int | None = Query(default=None, ge=1, le=30),
) -> TripRoadRoute:
    trip = service.get_trip(db, account.id, trip_id)
    if trip is None:
        raise HTTPException(404, "Trip not found")
    return await compute_trip_route(trip, settings=settings, day=day)


@router.put(
    "/{trip_id}",
    status_code=204,
    response_class=Response,
    summary="Update a trip using its current revision",
    dependencies=[Depends(require_auth_header)],
)
def update_trip(
    trip_id: UUID, trip: TripUpdate, db: DatabaseDep, account: CurrentAccountDep
) -> None:
    match service.update_trip(db, account.id, trip_id, trip):
        case "missing":
            raise HTTPException(404, "Trip not found")
        case "stale":
            raise HTTPException(409, "Trip changed. Reload before editing.")
        case "unknown_destination":
            raise HTTPException(422, "A destination does not exist in the catalog")


@router.delete(
    "/{trip_id}",
    status_code=204,
    response_class=Response,
    summary="Delete a trip",
    dependencies=[Depends(require_auth_header)],
)
def delete_trip(trip_id: UUID, db: DatabaseDep, account: CurrentAccountDep) -> None:
    if not service.delete_trip(db, account.id, trip_id):
        raise HTTPException(404, "Trip not found")


@router.get("/{trip_id}/share", summary="Read the owner’s current trip share link")
def get_trip_share(trip_id: UUID, db: DatabaseDep, account: CurrentAccountDep) -> TripShare:
    sharing = service.get_trip_share(db, account.id, trip_id)
    if sharing is None:
        raise HTTPException(404, "Trip not found")
    return sharing


@router.put(
    "/{trip_id}/share",
    summary="Enable sharing and return the active link token",
    dependencies=[Depends(require_auth_header)],
)
def enable_trip_share(
    trip_id: UUID,
    db: DatabaseDep,
    account: CurrentAccountDep,
    options: TripShareUpdate | None = None,
) -> TripShare:
    sharing = service.enable_trip_share(db, account.id, trip_id, options)
    if sharing is None:
        raise HTTPException(404, "Trip not found")
    return sharing


@router.delete(
    "/{trip_id}/share",
    status_code=204,
    response_class=Response,
    summary="Turn off sharing for a trip",
    dependencies=[Depends(require_auth_header)],
)
def disable_trip_share(trip_id: UUID, db: DatabaseDep, account: CurrentAccountDep) -> None:
    if not service.disable_trip_share(db, account.id, trip_id):
        raise HTTPException(404, "Trip not found")
