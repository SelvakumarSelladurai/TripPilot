"""Account-scoped itinerary persistence."""

from typing import Literal
from uuid import UUID, uuid4

from psycopg import Connection, sql
from psycopg.rows import DictRow, dict_row

from app.db.database import Database

UpdateResult = Literal["updated", "missing", "stale", "unknown_destination"]


def list_trips(db: Database, account_id: int) -> list[DictRow]:
    with db.connection() as conn, conn.cursor(row_factory=dict_row) as cursor:
        return cursor.execute(
            """
            SELECT t.id, t.title, t.day_count,
                   (SELECT count(*) FROM trip_stops AS s WHERE s.trip_id = t.id) AS stop_count
            FROM trips AS t
            WHERE t.account_id = %s
            ORDER BY t.updated_at DESC, t.id
            """,
            (account_id,),
        ).fetchall()


def _resolve_destinations(conn: Connection, days: list[list[str]]) -> dict[str, int] | None:
    slugs = {slug for stops in days for slug in stops}
    if not slugs:
        return {}
    destinations = dict(
        conn.execute(
            "SELECT slug, id FROM destinations WHERE slug = ANY(%s) FOR KEY SHARE",
            (list(slugs),),
        ).fetchall()
    )
    return destinations if destinations.keys() == slugs else None


def _insert_stops(
    conn: Connection, trip_id: UUID, days: list[list[str]], destinations: dict[str, int]
) -> None:
    if destinations:
        with conn.cursor() as cursor:
            cursor.executemany(
                """
                INSERT INTO trip_stops (trip_id, destination_id, day, position)
                VALUES (%s, %s, %s, %s)
                """,
                (
                    (trip_id, destinations[slug], day, position)
                    for day, stops in enumerate(days, 1)
                    for position, slug in enumerate(stops, 1)
                ),
            )


def create_trip(db: Database, account_id: int, title: str, days: list[list[str]]) -> UUID | None:
    trip_id = uuid4()
    with db.connection() as conn:
        destinations = _resolve_destinations(conn, days)
        if destinations is None:
            return None
        conn.execute(
            "INSERT INTO trips (id, account_id, title, day_count) VALUES (%s, %s, %s, %s)",
            (trip_id, account_id, title, len(days)),
        )
        _insert_stops(conn, trip_id, days, destinations)
    return trip_id


def _read_itinerary(
    db: Database, where: sql.SQL, parameters: tuple[UUID | int | str, ...]
) -> DictRow | None:
    with db.connection() as conn, conn.cursor(row_factory=dict_row) as cursor:
        return cursor.execute(
            sql.SQL("""
            SELECT t.id, t.title, t.day_count, t.revision,
                   COALESCE((
                       SELECT jsonb_agg(
                           jsonb_build_object(
                               'day', s.day, 'slug', d.slug, 'name_en', d.name_en, 'state', d.state
                           ) ORDER BY s.day, s.position
                       )
                       FROM trip_stops AS s
                       JOIN destinations AS d ON d.id = s.destination_id
                       WHERE s.trip_id = t.id
                   ), '[]'::jsonb) AS stops
            FROM trips AS t
            WHERE {}
            """).format(where),
            parameters,
        ).fetchone()


def get_trip(db: Database, account_id: int, trip_id: UUID) -> DictRow | None:
    return _read_itinerary(db, sql.SQL("t.id = %s AND t.account_id = %s"), (trip_id, account_id))


def get_shared_trip(db: Database, token: str) -> DictRow | None:
    db.prepare_catalog()
    return _read_itinerary(db, sql.SQL("t.share_token = %s"), (token,))


def get_trip_share(db: Database, account_id: int, trip_id: UUID) -> tuple[str | None] | None:
    with db.connection() as conn:
        return conn.execute(
            "SELECT share_token FROM trips WHERE id = %s AND account_id = %s",
            (trip_id, account_id),
        ).fetchone()


def enable_trip_share(db: Database, account_id: int, trip_id: UUID, token: str) -> str | None:
    with db.connection() as conn:
        row = conn.execute(
            """
            UPDATE trips SET share_token = COALESCE(share_token, %s)
            WHERE id = %s AND account_id = %s
            RETURNING share_token
            """,
            (token, trip_id, account_id),
        ).fetchone()
        return None if row is None else row[0]


def disable_trip_share(db: Database, account_id: int, trip_id: UUID) -> bool:
    with db.connection() as conn:
        return (
            conn.execute(
                "UPDATE trips SET share_token = NULL WHERE id = %s AND account_id = %s",
                (trip_id, account_id),
            ).rowcount
            == 1
        )


def replace_trip(
    db: Database,
    account_id: int,
    trip_id: UUID,
    *,
    title: str,
    revision: int,
    days: list[list[str]],
) -> UpdateResult:
    with db.connection() as conn:
        row = conn.execute(
            "SELECT revision FROM trips WHERE id = %s AND account_id = %s FOR UPDATE",
            (trip_id, account_id),
        ).fetchone()
        if row is None:
            return "missing"
        if row[0] != revision:
            return "stale"

        destinations = _resolve_destinations(conn, days)
        if destinations is None:
            return "unknown_destination"

        conn.execute(
            """
            UPDATE trips SET title = %s, day_count = %s,
                             revision = revision + 1, updated_at = now()
            WHERE id = %s AND account_id = %s
            """,
            (title, len(days), trip_id, account_id),
        )
        conn.execute("DELETE FROM trip_stops WHERE trip_id = %s", (trip_id,))
        _insert_stops(conn, trip_id, days, destinations)
        return "updated"


def delete_trip(db: Database, account_id: int, trip_id: UUID) -> bool:
    with db.connection() as conn:
        return (
            conn.execute(
                "DELETE FROM trips WHERE id = %s AND account_id = %s", (trip_id, account_id)
            ).rowcount
            == 1
        )
