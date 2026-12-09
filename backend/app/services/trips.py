from secrets import token_urlsafe
from uuid import UUID

from psycopg.rows import DictRow

from app.db.database import Database
from app.repositories import trips
from app.schemas.trips import (
    TripCreate,
    TripDetail,
    TripItinerary,
    TripShare,
    TripStop,
    TripSummary,
    TripUpdate,
)


def list_trips(db: Database, account_id: int) -> list[TripSummary]:
    return [TripSummary.model_validate(row) for row in trips.list_trips(db, account_id)]


def create_trip(db: Database, account_id: int, trip: TripCreate) -> TripSummary | None:
    days = trip.days if trip.days is not None else [[] for _ in range(trip.day_count)]
    trip_id = trips.create_trip(db, account_id, trip.title, days)
    if trip_id is None:
        return None
    return TripSummary(
        id=trip_id, title=trip.title, day_count=trip.day_count, stop_count=sum(map(len, days))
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
        {**_itinerary_fields(row), "id": row["id"], "revision": row["revision"]}
    )


def get_shared_trip(db: Database, token: str) -> TripItinerary | None:
    row = trips.get_shared_trip(db, token)
    return None if row is None else TripItinerary.model_validate(_itinerary_fields(row))


def get_trip_share(db: Database, account_id: int, trip_id: UUID) -> TripShare | None:
    row = trips.get_trip_share(db, account_id, trip_id)
    return None if row is None else TripShare(token=row[0])


def enable_trip_share(db: Database, account_id: int, trip_id: UUID) -> TripShare | None:
    token = trips.enable_trip_share(db, account_id, trip_id, token_urlsafe(32))
    return None if token is None else TripShare(token=token)


def disable_trip_share(db: Database, account_id: int, trip_id: UUID) -> bool:
    return trips.disable_trip_share(db, account_id, trip_id)


def update_trip(
    db: Database, account_id: int, trip_id: UUID, trip: TripUpdate
) -> trips.UpdateResult:
    return trips.replace_trip(
        db, account_id, trip_id, title=trip.title, revision=trip.revision, days=trip.days
    )


def delete_trip(db: Database, account_id: int, trip_id: UUID) -> bool:
    return trips.delete_trip(db, account_id, trip_id)
