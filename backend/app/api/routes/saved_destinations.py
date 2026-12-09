from fastapi import APIRouter, Depends, HTTPException, Response

from app.api.account_access import AccountRoute, CurrentAccountDep, require_auth_header
from app.api.deps import DatabaseDep
from app.api.routes.destinations import DestinationSlug
from app.schemas.destinations import DestinationError, DestinationSummary
from app.services import saved_destinations as service

router = APIRouter(
    prefix="/saved-destinations",
    tags=["saved destinations"],
    route_class=AccountRoute,
    responses={
        401: {"model": DestinationError, "description": "Sign in required"},
        503: {"model": DestinationError, "description": "Account service unavailable"},
    },
)


@router.get("", summary="List the signed-in account’s saved destinations")
def list_saved_destinations(
    db: DatabaseDep, account: CurrentAccountDep
) -> list[DestinationSummary]:
    return service.list_saved_destinations(db, account.id)


@router.put(
    "/{slug}",
    status_code=204,
    response_class=Response,
    summary="Save a destination",
    dependencies=[Depends(require_auth_header)],
    responses={404: {"model": DestinationError, "description": "Destination not found"}},
)
def save_destination(slug: DestinationSlug, db: DatabaseDep, account: CurrentAccountDep) -> None:
    if not service.save_destination(db, account.id, slug):
        raise HTTPException(404, "Destination not found")


@router.delete(
    "/{slug}",
    status_code=204,
    response_class=Response,
    summary="Remove a saved destination",
    dependencies=[Depends(require_auth_header)],
)
def remove_destination(slug: DestinationSlug, db: DatabaseDep, account: CurrentAccountDep) -> None:
    service.remove_destination(db, account.id, slug)
