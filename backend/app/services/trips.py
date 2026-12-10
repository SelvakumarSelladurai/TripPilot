from secrets import token_urlsafe
from uuid import UUID

from psycopg.rows import DictRow

from app.db.database import Database
from app.repositories import trips
from app.schemas.trips import (
    TripChecklistItem,
    TripCreate,
    TripDetail,
    TripItinerary,
    TripShare,
    TripShareUpdate,
    TripStop,
    TripStopInput,
    TripSummary,
    TripUpdate,
)


def list_trips(db: Database, account_id: int) -> list[TripSummary]:
    return [TripSummary.model_validate(row) for row in trips.list_trips(db, account_id)]


def create_trip(db: Database, account_id: int, trip: TripCreate) -> TripSummary | None:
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
    )


def _itinerary_fields(
    row: DictRow, *, include_notes: bool = True, include_checklist: bool = True
) -> dict:
    days: list[list[TripStop]] = [[] for _ in range(row["day_count"])]
    for stop in row["stops"]:
        payload = stop if include_notes else {**stop, "note": None}
        days[stop["day"] - 1].append(TripStop.model_validate(payload))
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
    return TripDetail.model_validate(
        {
            **_itinerary_fields(row, include_notes=True, include_checklist=True),
            "id": row["id"],
            "revision": row["revision"],
        }
    )


def get_shared_trip(db: Database, token: str) -> TripItinerary | None:
    row = trips.get_shared_trip(db, token)
    if row is None:
        return None
    return TripItinerary.model_validate(
        _itinerary_fields(
            row,
            include_notes=bool(row["share_notes"]),
            include_checklist=bool(row["share_checklist"]),
        )
    )


def get_trip_share(db: Database, account_id: int, trip_id: UUID) -> TripShare | None:
    row = trips.get_trip_share(db, account_id, trip_id)
    if row is None:
        return None
    return TripShare(token=row[0], share_notes=row[1], share_checklist=row[2])


def enable_trip_share(
    db: Database,
    account_id: int,
    trip_id: UUID,
    options: TripShareUpdate | None = None,
) -> TripShare | None:
    row = trips.enable_trip_share(
        db,
        account_id,
        trip_id,
        token_urlsafe(32),
        share_notes=None if options is None else options.share_notes,
        share_checklist=None if options is None else options.share_checklist,
    )
    if row is None:
        return None
    return TripShare(token=row[0], share_notes=row[1], share_checklist=row[2])


def disable_trip_share(db: Database, account_id: int, trip_id: UUID) -> bool:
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
        checklist=trip.checklist if "checklist" in trip.model_fields_set else None,
    )


def delete_trip(db: Database, account_id: int, trip_id: UUID) -> bool:
    return trips.delete_trip(db, account_id, trip_id)
