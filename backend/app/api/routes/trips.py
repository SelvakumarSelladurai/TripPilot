from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response

from app.api.account_access import AccountRoute, CurrentAccountDep, require_auth_header
from app.api.deps import DatabaseDep, SettingsDep
from app.repositories.expenses import ReadOnlyTrip, StaleExpenses
from app.schemas.expenses import ExpensePlan, ExpenseSummary, RepaymentChange
from app.schemas.transport import JourneyRoute, TransportSettings, TransportUpdate
from app.schemas.trip_drafts import TripDraft, TripDraftNeedsInput, TripDraftRequest
from app.schemas.trip_routes import TripRoadRoute
from app.schemas.trips import (
    CollaboratorInvite,
    CollaboratorRoleUpdate,
    CollaboratorUsername,
    TripCollaborator,
    TripCreate,
    TripDetail,
    TripInvitation,
    TripShare,
    TripShareUpdate,
    TripSummary,
    TripUpdate,
)
from app.services import expenses
from app.services import trips as service
from app.services.destinations import DestinationCatalogUnavailable
from app.services.journeys import compute_journey
from app.services.routing import compute_trip_route
from app.services.trip_drafts import draft_trip

router = APIRouter(prefix="/trips", tags=["trips"], route_class=AccountRoute)


@router.get("", summary="List the signed-in account’s own and shared trips")
def list_trips(db: DatabaseDep, account: CurrentAccountDep) -> list[TripSummary]:
    return service.list_trips(db, account.id)


@router.get("/invitations", summary="List pending trip invitations for the signed-in account")
def list_invitations(db: DatabaseDep, account: CurrentAccountDep) -> list[TripInvitation]:
    return service.list_invitations(db, account.id)


@router.post(
    "/invitations/{trip_id}/accept",
    status_code=204,
    response_class=Response,
    summary="Accept a pending trip invitation",
    dependencies=[Depends(require_auth_header)],
)
def accept_invitation(trip_id: UUID, db: DatabaseDep, account: CurrentAccountDep) -> None:
    if not service.accept_invitation(db, account.id, trip_id):
        raise HTTPException(404, "Invitation not found")


@router.delete(
    "/invitations/{trip_id}",
    status_code=204,
    response_class=Response,
    summary="Decline a pending invitation or leave a shared trip",
    dependencies=[Depends(require_auth_header)],
)
def leave_or_decline_trip(trip_id: UUID, db: DatabaseDep, account: CurrentAccountDep) -> None:
    if not service.remove_membership(db, account.id, trip_id):
        raise HTTPException(404, "Invitation not found")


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
    created = service.create_trip(db, account.id, account.username, trip)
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
    journey: bool = Query(default=False, description="Include transport, estimates and costs"),
) -> JourneyRoute | TripRoadRoute:
    if journey:
        plan = service.get_trip_transport(db, account.id, trip_id)
        if plan is None:
            raise HTTPException(404, "Trip not found")
        trip, transport = plan
        return await compute_journey(trip, transport, settings, day)
    trip = service.get_trip(db, account.id, trip_id)
    if trip is None:
        raise HTTPException(404, "Trip not found")
    return await compute_trip_route(trip, settings=settings, day=day)


@router.get("/{trip_id}/transport", summary="Read the current private transport settings")
def get_trip_transport(
    trip_id: UUID, db: DatabaseDep, account: CurrentAccountDep
) -> TransportSettings:
    plan = service.get_trip_transport(db, account.id, trip_id)
    if plan is None:
        raise HTTPException(404, "Trip not found")
    return plan[1]


@router.put(
    "/{trip_id}/transport",
    status_code=204,
    response_class=Response,
    summary="Replace the transport plan using the current trip revision",
    dependencies=[Depends(require_auth_header)],
)
def update_trip_transport(
    trip_id: UUID, update: TransportUpdate, db: DatabaseDep, account: CurrentAccountDep
) -> None:
    match service.update_transport(db, account.id, trip_id, update):
        case "missing":
            raise HTTPException(404, "Trip not found")
        case "forbidden":
            raise HTTPException(403, "You have view-only access to this trip")
        case "stale":
            raise HTTPException(409, "Trip changed. Reload before editing.")
        case "invalid_leg":
            raise HTTPException(422, "Transport overrides must match consecutive itinerary stops")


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
        case "forbidden":
            raise HTTPException(403, "You have view-only access to this trip")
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
    match service.delete_trip(db, account.id, trip_id):
        case "missing":
            raise HTTPException(404, "Trip not found")
        case "forbidden":
            raise HTTPException(403, "Only the trip owner can delete this trip")


@router.get("/{trip_id}/share", summary="Read the owner’s current trip share link")
def get_trip_share(trip_id: UUID, db: DatabaseDep, account: CurrentAccountDep) -> TripShare:
    status, sharing = service.get_trip_share(db, account.id, trip_id)
    if status == "forbidden":
        raise HTTPException(403, "Only the trip owner can manage share links")
    if status == "missing" or sharing is None:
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
    status, sharing = service.enable_trip_share(db, account.id, trip_id, options)
    if status == "forbidden":
        raise HTTPException(403, "Only the trip owner can manage share links")
    if status == "missing" or sharing is None:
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
    match service.disable_trip_share(db, account.id, trip_id):
        case "forbidden":
            raise HTTPException(403, "Only the trip owner can manage share links")
        case "missing":
            raise HTTPException(404, "Trip not found")


@router.get("/{trip_id}/collaborators", summary="List collaborators and pending invites")
def list_collaborators(
    trip_id: UUID, db: DatabaseDep, account: CurrentAccountDep
) -> list[TripCollaborator]:
    status, collaborators = service.list_collaborators(db, account.id, trip_id)
    if status == "forbidden":
        raise HTTPException(403, "Only the trip owner can manage collaborators")
    if status == "missing":
        raise HTTPException(404, "Trip not found")
    return collaborators


@router.post(
    "/{trip_id}/collaborators",
    status_code=201,
    summary="Invite an existing TripPilot account to collaborate on a trip",
    dependencies=[Depends(require_auth_header)],
)
def invite_collaborator(
    trip_id: UUID,
    invite: CollaboratorInvite,
    db: DatabaseDep,
    account: CurrentAccountDep,
) -> TripCollaborator:
    status, collaborator = service.invite_collaborator(db, account.id, trip_id, invite)
    match status:
        case "created":
            assert collaborator is not None
            return collaborator
        case "forbidden":
            raise HTTPException(403, "Only the trip owner can manage collaborators")
        case "missing":
            raise HTTPException(404, "Trip not found")
        case "account_not_found":
            raise HTTPException(404, "Account not found")
        case "self_invite":
            raise HTTPException(422, "You already own this trip")
        case "duplicate":
            raise HTTPException(409, "This account already has access or a pending invitation")
        case "limit_reached":
            raise HTTPException(422, "Collaborator limit reached")


@router.patch(
    "/{trip_id}/collaborators/{username}",
    summary="Update a collaborator’s viewer or editor role",
    dependencies=[Depends(require_auth_header)],
)
def update_collaborator_role(
    trip_id: UUID,
    username: CollaboratorUsername,
    update: CollaboratorRoleUpdate,
    db: DatabaseDep,
    account: CurrentAccountDep,
) -> TripCollaborator:
    status, collaborator = service.update_collaborator_role(
        db, account.id, trip_id, username, update
    )
    match status:
        case "updated":
            assert collaborator is not None
            return collaborator
        case "forbidden":
            raise HTTPException(403, "Only the trip owner can manage collaborators")
        case "missing":
            raise HTTPException(404, "Trip not found")
        case "collaborator_missing":
            raise HTTPException(404, "Collaborator not found")


@router.delete(
    "/{trip_id}/collaborators/{username}",
    status_code=204,
    response_class=Response,
    summary="Revoke a collaborator’s access or pending invitation",
    dependencies=[Depends(require_auth_header)],
)
def revoke_collaborator(
    trip_id: UUID,
    username: CollaboratorUsername,
    db: DatabaseDep,
    account: CurrentAccountDep,
) -> None:
    match service.revoke_collaborator(db, account.id, trip_id, username):
        case "revoked":
            return None
        case "forbidden":
            raise HTTPException(403, "Only the trip owner can manage collaborators")
        case "missing":
            raise HTTPException(404, "Trip not found")
        case "collaborator_missing":
            raise HTTPException(404, "Collaborator not found")


@router.get(
    "/{trip_id}/expenses", summary="View the budget, splits and repayment suggestions in paise"
)
def get_expenses(trip_id: UUID, db: DatabaseDep, account: CurrentAccountDep) -> ExpenseSummary:
    result = expenses.get_summary(db, account.id, trip_id)
    if result is None:
        raise HTTPException(404, "Trip not found")
    return result


@router.put(
    "/{trip_id}/expenses",
    summary="Update expenses or record or undo a repayment at the current revision",
    dependencies=[Depends(require_auth_header)],
)
def update_expenses(
    trip_id: UUID, plan: ExpensePlan | RepaymentChange, db: DatabaseDep, account: CurrentAccountDep
) -> ExpenseSummary:
    try:
        result = expenses.update_summary(db, account.id, trip_id, plan)
    except expenses.InvalidRepayment:
        raise HTTPException(422, "Invalid repayment for current balances") from None
    except ReadOnlyTrip:
        raise HTTPException(403, "Trip is read-only") from None
    except StaleExpenses:
        raise HTTPException(409, "Expenses changed. Reload before saving.") from None
    if result is None:
        raise HTTPException(404, "Trip not found")
    return result
