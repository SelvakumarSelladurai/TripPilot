from uuid import UUID

from app.db.database import Database
from app.repositories import trips
from app.schemas.trips import TripCreate, TripDetail, TripStop, TripSummary, TripUpdate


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


def get_trip(db: Database, account_id: int, trip_id: UUID) -> TripDetail | None:
    row = trips.get_trip(db, account_id, trip_id)
    if row is None:
        return None
    days: list[list[TripStop]] = [[] for _ in range(row["day_count"])]
    for stop in row["stops"]:
        days[stop["day"] - 1].append(TripStop.model_validate(stop))
    return TripDetail.model_validate({**row, "days": days, "stop_count": len(row["stops"])})


def update_trip(
    db: Database, account_id: int, trip_id: UUID, trip: TripUpdate
) -> trips.UpdateResult:
    return trips.replace_trip(
        db, account_id, trip_id, title=trip.title, revision=trip.revision, days=trip.days
    )


def delete_trip(db: Database, account_id: int, trip_id: UUID) -> bool:
    return trips.delete_trip(db, account_id, trip_id)
