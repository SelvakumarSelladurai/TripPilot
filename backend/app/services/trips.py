from secrets import token_urlsafe
from uuid import UUID

from psycopg.rows import DictRow

from app.db.database import Database
from app.repositories import trips
from app.schemas.transport import TransportSettings, TransportUpdate
from app.schemas.trips import (
    CollaboratorInvite,
    CollaboratorRoleUpdate,
    ScheduledTripStop,
    SharedBudget,
    SharedItinerary,
    TripChecklistItem,
    TripCollaborator,
    TripCreate,
    TripDetail,
    TripInvitation,
    TripShare,
    TripShareUpdate,
    TripStop,
    TripStopInput,
    TripSummary,
    TripUpdate,
)
from app.services.expenses import summarize


def list_trips(db: Database, account_id: int) -> list[TripSummary]:
    return [TripSummary.model_validate(row) for row in trips.list_trips(db, account_id)]


def create_trip(
    db: Database, account_id: int, username: str, trip: TripCreate
) -> TripSummary | None:
    days: list[list[TripStopInput]] = (
        list(trip.days) if trip.days is not None else [[] for _ in range(trip.day_count)]
    )
    checklist = trip.checklist or ()
    trip_id = trips.create_trip(
        db,
        account_id,
        trip.title,
        days,
        start_date=trip.start_date,
        day_start_times=trip.day_start_times or (),
        checklist=checklist,
    )
    if trip_id is None:
        return None
    return TripSummary(
        id=trip_id,
        title=trip.title,
        day_count=trip.day_count,
        stop_count=sum(map(len, days)),
        start_date=trip.start_date,
        access_role="owner",
        owner_username=username,
    )


def _itinerary_fields(
    row: DictRow,
    *,
    include_notes: bool = True,
    include_checklist: bool = True,
    private: bool = False,
) -> dict:
    days: list[list[TripStop]] = [[] for _ in range(row["day_count"])]
    stop_schema = ScheduledTripStop if private else TripStop
    for stop in row["stops"]:
        payload = stop if include_notes else {**stop, "note": None}
        days[stop["day"] - 1].append(stop_schema.model_validate(payload))
    checklist = (
        [TripChecklistItem.model_validate(item) for item in row["checklist"]]
        if include_checklist
        else None
    )
    return {
        "title": row["title"],
        "day_count": row["day_count"],
        "stop_count": len(row["stops"]),
        "start_date": row["start_date"],
        "days": days,
        "checklist": checklist,
    }


def get_trip(db: Database, account_id: int, trip_id: UUID) -> TripDetail | None:
    row = trips.get_trip(db, account_id, trip_id)
    if row is None:
        return None
    return _trip_detail(row)


def _trip_detail(row: DictRow) -> TripDetail:
    return TripDetail.model_validate(
        {
            **_itinerary_fields(row, private=True),
            "day_start_times": row["day_start_times"],
            "id": row["id"],
            "revision": row["revision"],
            "access_role": row["access_role"],
            "owner_username": row["owner_username"],
        }
    )


def get_trip_transport(
    db: Database, account_id: int, trip_id: UUID
) -> tuple[TripDetail, TransportSettings] | None:
    row = trips.get_trip(db, account_id, trip_id, include_transport=True)
    if row is None:
        return None
    return _trip_detail(row), TransportSettings.model_validate(row["transport"] or {})


def update_transport(db: Database, account_id: int, trip_id: UUID, update: TransportUpdate):
    return trips.replace_transport(db, account_id, trip_id, update)


def get_shared_trip(db: Database, token: str) -> SharedItinerary | None:
    row = trips.get_shared_trip(db, token)
    if row is None:
        return None
    budget = None
    if "ledger" in row:
        budget = SharedBudget.model_validate(summarize(row["ledger"]), from_attributes=True)
    return SharedItinerary(
        budget=budget,
        **_itinerary_fields(
            row,
            include_notes=bool(row["share_notes"]),
            include_checklist=bool(row["share_checklist"]),
        ),
    )


def get_trip_share(
    db: Database, account_id: int, trip_id: UUID
) -> tuple[trips.ShareAccessResult, TripShare | None]:
    status, row = trips.get_trip_share(db, account_id, trip_id)
    if status != "ok" or row is None:
        return (status, None)
    return (
        status,
        TripShare(token=row[0], share_notes=row[1], share_checklist=row[2], share_budget=row[3]),
    )


def enable_trip_share(
    db: Database,
    account_id: int,
    trip_id: UUID,
    options: TripShareUpdate | None = None,
) -> tuple[trips.ShareAccessResult, TripShare | None]:
    status, row = trips.enable_trip_share(
        db,
        account_id,
        trip_id,
        token_urlsafe(32),
        share_notes=None if options is None else options.share_notes,
        share_checklist=None if options is None else options.share_checklist,
        share_budget=None if options is None else options.share_budget,
    )
    if status != "ok" or row is None:
        return (status, None)
    return (
        status,
        TripShare(token=row[0], share_notes=row[1], share_checklist=row[2], share_budget=row[3]),
    )


def disable_trip_share(db: Database, account_id: int, trip_id: UUID) -> trips.ShareAccessResult:
    return trips.disable_trip_share(db, account_id, trip_id)


def update_trip(
    db: Database, account_id: int, trip_id: UUID, trip: TripUpdate
) -> trips.UpdateResult:
    return trips.replace_trip(
        db,
        account_id,
        trip_id,
        title=trip.title,
        revision=trip.revision,
        days=trip.days,
        update_start_date="start_date" in trip.model_fields_set,
        start_date=trip.start_date,
        day_start_times=trip.day_start_times,
        checklist=trip.checklist if "checklist" in trip.model_fields_set else None,
    )


def delete_trip(db: Database, account_id: int, trip_id: UUID) -> trips.DeleteResult:
    return trips.delete_trip(db, account_id, trip_id)


def list_invitations(db: Database, account_id: int) -> list[TripInvitation]:
    return [TripInvitation.model_validate(row) for row in trips.list_invitations(db, account_id)]


def accept_invitation(db: Database, account_id: int, trip_id: UUID) -> bool:
    return trips.accept_invitation(db, account_id, trip_id)


def remove_membership(db: Database, account_id: int, trip_id: UUID) -> bool:
    return trips.remove_membership(db, account_id, trip_id)


def list_collaborators(
    db: Database, account_id: int, trip_id: UUID
) -> tuple[trips.CollaboratorListResult, list[TripCollaborator]]:
    status, rows = trips.list_collaborators(db, account_id, trip_id)
    return (status, [TripCollaborator.model_validate(row) for row in rows])


def invite_collaborator(
    db: Database, account_id: int, trip_id: UUID, invite: CollaboratorInvite
) -> tuple[trips.InviteResult, TripCollaborator | None]:
    status, row = trips.invite_collaborator(
        db, account_id, trip_id, username=invite.username, role=invite.role
    )
    return (
        status,
        TripCollaborator.model_validate(row) if status == "created" and row is not None else None,
    )


def update_collaborator_role(
    db: Database,
    account_id: int,
    trip_id: UUID,
    username: str,
    update: CollaboratorRoleUpdate,
) -> tuple[trips.RoleUpdateResult, TripCollaborator | None]:
    status, row = trips.update_collaborator_role(
        db, account_id, trip_id, username=username, role=update.role
    )
    return (
        status,
        TripCollaborator.model_validate(row) if status == "updated" and row is not None else None,
    )


def revoke_collaborator(
    db: Database, account_id: int, trip_id: UUID, username: str
) -> trips.RevokeResult:
    return trips.revoke_collaborator(db, account_id, trip_id, username=username)
