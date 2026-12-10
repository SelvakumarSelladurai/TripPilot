from secrets import token_urlsafe
from uuid import UUID

from psycopg.rows import DictRow

from app.db.database import Database
from app.repositories import trips
from app.schemas.trips import (
    CollaboratorInvite,
    CollaboratorRoleUpdate,
    TripCollaborator,
    TripCreate,
    TripDetail,
    TripInvitation,
    TripItinerary,
    TripShare,
    TripStop,
    TripSummary,
    TripUpdate,
)


def list_trips(db: Database, account_id: int) -> list[TripSummary]:
    return [TripSummary.model_validate(row) for row in trips.list_trips(db, account_id)]


def create_trip(
    db: Database, account_id: int, username: str, trip: TripCreate
) -> TripSummary | None:
    days = trip.days if trip.days is not None else [[] for _ in range(trip.day_count)]
    trip_id = trips.create_trip(db, account_id, trip.title, days)
    if trip_id is None:
        return None
    return TripSummary(
        id=trip_id,
        title=trip.title,
        day_count=trip.day_count,
        stop_count=sum(map(len, days)),
        access_role="owner",
        owner_username=username,
    )


def _itinerary_fields(row: DictRow) -> dict:
    days: list[list[TripStop]] = [[] for _ in range(row["day_count"])]
    for stop in row["stops"]:
        days[stop["day"] - 1].append(TripStop.model_validate(stop))
    return {
        "title": row["title"],
        "day_count": row["day_count"],
        "stop_count": len(row["stops"]),
        "days": days,
    }


def get_trip(db: Database, account_id: int, trip_id: UUID) -> TripDetail | None:
    row = trips.get_trip(db, account_id, trip_id)
    if row is None:
        return None
    return TripDetail.model_validate(
        {
            **_itinerary_fields(row),
            "id": row["id"],
            "revision": row["revision"],
            "access_role": row["access_role"],
            "owner_username": row["owner_username"],
        }
    )


def get_shared_trip(db: Database, token: str) -> TripItinerary | None:
    row = trips.get_shared_trip(db, token)
    return None if row is None else TripItinerary.model_validate(_itinerary_fields(row))


def get_trip_share(
    db: Database, account_id: int, trip_id: UUID
) -> tuple[trips.ShareAccessResult, TripShare | None]:
    status, token = trips.get_trip_share(db, account_id, trip_id)
    return (status, TripShare(token=token)) if status == "ok" else (status, None)


def enable_trip_share(
    db: Database, account_id: int, trip_id: UUID
) -> tuple[trips.ShareAccessResult, TripShare | None]:
    status, token = trips.enable_trip_share(db, account_id, trip_id, token_urlsafe(32))
    return (status, TripShare(token=token)) if status == "ok" else (status, None)


def disable_trip_share(db: Database, account_id: int, trip_id: UUID) -> trips.ShareAccessResult:
    return trips.disable_trip_share(db, account_id, trip_id)


def update_trip(
    db: Database, account_id: int, trip_id: UUID, trip: TripUpdate
) -> trips.UpdateResult:
    return trips.replace_trip(
        db, account_id, trip_id, title=trip.title, revision=trip.revision, days=trip.days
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
