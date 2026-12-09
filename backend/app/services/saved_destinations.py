"""Account-scoped destination bookmarks."""

from app.db.database import Database
from app.repositories import saved_destinations
from app.schemas.destinations import DestinationSummary


def list_saved_destinations(db: Database, account_id: int) -> list[DestinationSummary]:
    return [
        DestinationSummary.model_validate(row)
        for row in saved_destinations.list_saved_destinations(db, account_id)
    ]


def save_destination(db: Database, account_id: int, slug: str) -> bool:
    return saved_destinations.save_destination(db, account_id, slug)


def remove_destination(db: Database, account_id: int, slug: str) -> None:
    saved_destinations.remove_destination(db, account_id, slug)
