"""Load the bundled destination catalog into the caller's startup transaction."""

from pathlib import Path

from psycopg import Connection
from pydantic import TypeAdapter

from app.core.regions import STATE_SLUGS
from app.schemas.destinations import DestinationResponse

CATALOG_PATH = Path(__file__).parents[1] / "data" / "destinations.json"
INDIA_CATALOG_PATH = CATALOG_PATH.with_name("india-destinations.json")
CATALOG_ADAPTER = TypeAdapter(list[DestinationResponse])


def load_catalog() -> list[DestinationResponse]:
    catalog = CATALOG_ADAPTER.validate_json(CATALOG_PATH.read_bytes())
    catalog.extend(CATALOG_ADAPTER.validate_json(INDIA_CATALOG_PATH.read_bytes()))
    if not catalog or len({entry.slug for entry in catalog}) != len(catalog):
        raise ValueError("The destination catalog must contain unique slugs and cannot be empty")
    if {entry.state for entry in catalog} != STATE_SLUGS:
        raise ValueError("The destination catalog must cover every supported state and territory")
    return catalog


def seed_destinations(conn: Connection) -> None:
    catalog = load_catalog()
    with conn.cursor() as cursor:
        # Clear bundled child rows before inserting any replacements so an alias can move
        # between bundled destinations in a single catalog update.
        destination_ids = []
        for destination in catalog:
            cursor.execute(
                """
                INSERT INTO destinations (slug, name_en, name_ta, state, district, description,
                                          best_time_to_visit)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                ON CONFLICT (slug) DO UPDATE SET
                    name_en = EXCLUDED.name_en,
                    name_ta = EXCLUDED.name_ta,
                    state = EXCLUDED.state,
                    district = EXCLUDED.district,
                    description = EXCLUDED.description,
                    best_time_to_visit = EXCLUDED.best_time_to_visit
                RETURNING id
                """,
                (
                    destination.slug,
                    destination.name_en,
                    destination.name_ta,
                    destination.state,
                    destination.district,
                    destination.description,
                    destination.best_time_to_visit,
                ),
            )
            (destination_id,) = cursor.fetchone()
            destination_ids.append(destination_id)

        cursor.execute(
            "DELETE FROM destination_aliases WHERE destination_id = ANY(%s)", (destination_ids,)
        )
        cursor.execute(
            "DELETE FROM destination_highlights WHERE destination_id = ANY(%s)", (destination_ids,)
        )
        cursor.executemany(
            "INSERT INTO destination_aliases (destination_id, alias) VALUES (%s, %s)",
            [
                (destination_id, alias)
                for destination_id, destination in zip(destination_ids, catalog, strict=True)
                for alias in destination.aliases
            ],
        )
        cursor.executemany(
            """
            INSERT INTO destination_highlights (destination_id, category, position, content)
            VALUES (%s, %s, %s, %s)
            """,
            [
                (destination_id, category, position, content)
                for destination_id, destination in zip(destination_ids, catalog, strict=True)
                for category, items in destination.highlights.model_dump().items()
                for position, content in enumerate(items, start=1)
            ],
        )
