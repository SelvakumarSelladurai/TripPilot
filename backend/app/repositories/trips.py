"""Account-scoped itinerary persistence."""

from collections.abc import Sequence
from datetime import date
from typing import Literal
from uuid import UUID, uuid4

from psycopg import Connection, sql
from psycopg.rows import DictRow, dict_row

from app.db.database import Database
from app.schemas.trips import TripChecklistItem, TripStopInput

UpdateResult = Literal["updated", "missing", "stale", "unknown_destination"]


def list_trips(db: Database, account_id: int) -> list[DictRow]:
    with db.connection() as conn, conn.cursor(row_factory=dict_row) as cursor:
        return cursor.execute(
            """
            SELECT t.id, t.title, t.day_count, t.start_date,
                   (SELECT count(*) FROM trip_stops AS s WHERE s.trip_id = t.id) AS stop_count
            FROM trips AS t
            WHERE t.account_id = %s
            ORDER BY t.updated_at DESC, t.id
            """,
            (account_id,),
        ).fetchall()


def _resolve_destinations(
    conn: Connection, days: Sequence[Sequence[TripStopInput]]
) -> dict[str, int] | None:
    slugs = {stop.slug for stops in days for stop in stops}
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
    conn: Connection,
    trip_id: UUID,
    days: Sequence[Sequence[TripStopInput]],
    destinations: dict[str, int],
) -> None:
    if destinations:
        with conn.cursor() as cursor:
            cursor.executemany(
                """
                INSERT INTO trip_stops (trip_id, destination_id, day, position, planned_time, note)
                VALUES (%s, %s, %s, %s, %s, %s)
                """,
                (
                    (
                        trip_id,
                        destinations[stop.slug],
                        day,
                        position,
                        stop.planned_time,
                        stop.note,
                    )
                    for day, stops in enumerate(days, 1)
                    for position, stop in enumerate(stops, 1)
                ),
            )


def _insert_checklist(
    conn: Connection, trip_id: UUID, checklist: Sequence[TripChecklistItem]
) -> None:
    if checklist:
        with conn.cursor() as cursor:
            cursor.executemany(
                """
                INSERT INTO trip_checklist_items (trip_id, position, label, completed)
                VALUES (%s, %s, %s, %s)
                """,
                (
                    (trip_id, position, item.label, item.completed)
                    for position, item in enumerate(checklist, 1)
                ),
            )


def create_trip(
    db: Database,
    account_id: int,
    title: str,
    days: Sequence[Sequence[TripStopInput]],
    *,
    start_date: date | None = None,
    checklist: Sequence[TripChecklistItem] = (),
) -> UUID | None:
    trip_id = uuid4()
    with db.connection() as conn:
        destinations = _resolve_destinations(conn, days)
        if destinations is None:
            return None
        conn.execute(
            """
            INSERT INTO trips (id, account_id, title, day_count, start_date)
            VALUES (%s, %s, %s, %s, %s)
            """,
            (trip_id, account_id, title, len(days), start_date),
        )
        _insert_stops(conn, trip_id, days, destinations)
        _insert_checklist(conn, trip_id, checklist)
    return trip_id


def _read_itinerary(
    db: Database, where: sql.SQL, parameters: tuple[UUID | int | str, ...]
) -> DictRow | None:
    with db.connection() as conn, conn.cursor(row_factory=dict_row) as cursor:
        return cursor.execute(
            sql.SQL("""
            SELECT t.id, t.title, t.day_count, t.revision, t.start_date,
                   t.share_notes, t.share_checklist,
                   COALESCE((
                       SELECT jsonb_agg(
                           jsonb_build_object(
                               'day', s.day,
                               'slug', d.slug,
                               'name_en', d.name_en,
                               'state', d.state,
                               'planned_time', s.planned_time,
                               'note', s.note
                           ) ORDER BY s.day, s.position
                       )
                       FROM trip_stops AS s
                       JOIN destinations AS d ON d.id = s.destination_id
                       WHERE s.trip_id = t.id
                   ), '[]'::jsonb) AS stops,
                   COALESCE((
                       SELECT jsonb_agg(
                           jsonb_build_object(
                               'label', c.label,
                               'completed', c.completed
                           ) ORDER BY c.position
                       )
                       FROM trip_checklist_items AS c
                       WHERE c.trip_id = t.id
                   ), '[]'::jsonb) AS checklist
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


def get_trip_share(
    db: Database, account_id: int, trip_id: UUID
) -> tuple[str | None, bool, bool] | None:
    with db.connection() as conn:
        return conn.execute(
            """
            SELECT share_token, share_notes, share_checklist
            FROM trips
            WHERE id = %s AND account_id = %s
            """,
            (trip_id, account_id),
        ).fetchone()


def enable_trip_share(
    db: Database,
    account_id: int,
    trip_id: UUID,
    token: str,
    *,
    share_notes: bool | None = None,
    share_checklist: bool | None = None,
) -> tuple[str, bool, bool] | None:
    with db.connection() as conn:
        row = conn.execute(
            """
            UPDATE trips
            SET share_token = COALESCE(share_token, %s),
                share_notes = COALESCE(%s, share_notes),
                share_checklist = COALESCE(%s, share_checklist)
            WHERE id = %s AND account_id = %s
            RETURNING share_token, share_notes, share_checklist
            """,
            (token, share_notes, share_checklist, trip_id, account_id),
        ).fetchone()
        return None if row is None else (row[0], row[1], row[2])


def disable_trip_share(db: Database, account_id: int, trip_id: UUID) -> bool:
    with db.connection() as conn:
        return (
            conn.execute(
                """
                UPDATE trips
                SET share_token = NULL, share_notes = false, share_checklist = false
                WHERE id = %s AND account_id = %s
                """,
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
    days: Sequence[Sequence[TripStopInput]],
    update_start_date: bool = False,
    start_date: date | None = None,
    checklist: Sequence[TripChecklistItem] | None = None,
) -> UpdateResult:
    with db.connection() as conn:
        row = conn.execute(
            "SELECT revision, start_date FROM trips WHERE id = %s AND account_id = %s FOR UPDATE",
            (trip_id, account_id),
        ).fetchone()
        if row is None:
            return "missing"
        if row[0] != revision:
            return "stale"

        destinations = _resolve_destinations(conn, days)
        if destinations is None:
            return "unknown_destination"

        next_start_date = start_date if update_start_date else row[1]
        conn.execute(
            """
            UPDATE trips SET title = %s, day_count = %s, start_date = %s,
                             revision = revision + 1, updated_at = now()
            WHERE id = %s AND account_id = %s
            """,
            (title, len(days), next_start_date, trip_id, account_id),
        )
        conn.execute("DELETE FROM trip_stops WHERE trip_id = %s", (trip_id,))
        _insert_stops(conn, trip_id, days, destinations)
        if checklist is not None:
            conn.execute("DELETE FROM trip_checklist_items WHERE trip_id = %s", (trip_id,))
            _insert_checklist(conn, trip_id, checklist)
        return "updated"


def delete_trip(db: Database, account_id: int, trip_id: UUID) -> bool:
    with db.connection() as conn:
        return (
            conn.execute(
                "DELETE FROM trips WHERE id = %s AND account_id = %s", (trip_id, account_id)
            ).rowcount
            == 1
        )
