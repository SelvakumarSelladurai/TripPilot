"""Account-scoped and collaborative itinerary persistence."""

from collections.abc import Sequence
from datetime import date
from typing import Literal
from uuid import UUID, uuid4

from psycopg import Connection, sql
from psycopg.rows import DictRow, dict_row

from app.db.database import Database
from app.repositories.expenses import read_ledger
from app.schemas.transport import TransportUpdate
from app.schemas.trips import TripChecklistItem, TripStopInput

MAX_COLLABORATORS_PER_TRIP = 50

UpdateResult = Literal["updated", "missing", "forbidden", "stale", "unknown_destination"]
DeleteResult = Literal["deleted", "missing", "forbidden"]
ShareAccessResult = Literal["ok", "missing", "forbidden"]
CollaboratorListResult = Literal["ok", "missing", "forbidden"]
InviteResult = Literal[
    "created",
    "missing",
    "forbidden",
    "account_not_found",
    "self_invite",
    "duplicate",
    "limit_reached",
]
RoleUpdateResult = Literal["updated", "missing", "forbidden", "collaborator_missing"]
RevokeResult = Literal["revoked", "missing", "forbidden", "collaborator_missing"]


def list_trips(db: Database, account_id: int) -> list[DictRow]:
    with db.connection() as conn, conn.cursor(row_factory=dict_row) as cursor:
        return cursor.execute(
            """
            SELECT t.id, t.title, t.day_count, t.start_date,
                   (SELECT count(*) FROM trip_stops AS s WHERE s.trip_id = t.id) AS stop_count,
                   CASE WHEN t.account_id = %s THEN 'owner' ELSE tc.role END AS access_role,
                   owner.username AS owner_username
            FROM trips AS t
            JOIN accounts AS owner ON owner.id = t.account_id
            LEFT JOIN trip_collaborators AS tc
              ON tc.trip_id = t.id AND tc.account_id = %s AND tc.status = 'accepted'
            WHERE t.account_id = %s OR tc.account_id IS NOT NULL
            ORDER BY t.updated_at DESC, t.id
            """,
            (account_id, account_id, account_id),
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
    existing_durations: dict[tuple[int, int], int] | None = None,
) -> None:
    if destinations:
        durations = existing_durations or {}
        with conn.cursor() as cursor:
            cursor.executemany(
                """
                INSERT INTO trip_stops
                    (trip_id, destination_id, day, position, planned_time, note,
                     visit_duration_minutes)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    (
                        trip_id,
                        destinations[stop.slug],
                        day,
                        position,
                        stop.planned_time,
                        stop.note,
                        stop.visit_duration_minutes
                        if "visit_duration_minutes" in stop.model_fields_set
                        else durations.get((day, destinations[stop.slug])),
                    )
                    for day, stops in enumerate(days, 1)
                    for position, stop in enumerate(stops, 1)
                ),
            )


def _insert_day_starts(conn: Connection, trip_id: UUID, start_times: Sequence[str | None]) -> None:
    entries = [
        (trip_id, day, start) for day, start in enumerate(start_times, 1) if start is not None
    ]
    if entries:
        with conn.cursor() as cursor:
            cursor.executemany(
                "INSERT INTO trip_day_schedules (trip_id, day, start_time) "
                "VALUES (%s, %s, %s::time)",
                entries,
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
    day_start_times: Sequence[str | None] = (),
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
        _insert_day_starts(conn, trip_id, day_start_times)
        _insert_checklist(conn, trip_id, checklist)
    return trip_id


def _read_itinerary(
    db: Database,
    *,
    select_extra: sql.SQL,
    joins: sql.SQL,
    where: sql.SQL,
    parameters: tuple[UUID | int | str, ...],
    public: bool = False,
) -> DictRow | None:
    with db.connection() as conn, conn.cursor(row_factory=dict_row) as cursor:
        row = cursor.execute(
            sql.SQL("""
            SELECT t.id, t.title, t.day_count, t.revision, t.start_date,
                   t.share_notes, t.share_checklist{},
                   COALESCE((
                       SELECT jsonb_agg(
                           jsonb_build_object(
                               'day', s.day,
                               'slug', d.slug,
                               'name_en', d.name_en,
                               'state', d.state,
                               'planned_time', s.planned_time,
                               'note', s.note,
                               'visit_duration_minutes', s.visit_duration_minutes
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
            {}
            WHERE {}
            {}
            """).format(select_extra, joins, where, sql.SQL("FOR SHARE OF t" if public else "")),
            parameters,
        ).fetchone()
        if public and row and row["share_budget"]:
            row["ledger"] = read_ledger(conn, row["id"])
        return row


def get_trip(
    db: Database, account_id: int, trip_id: UUID, *, include_transport: bool = False
) -> DictRow | None:
    transport = (
        sql.SQL("""
        , (SELECT (to_jsonb(settings) - 'trip_id') || jsonb_build_object(
            'overrides', COALESCE((
                SELECT jsonb_agg(to_jsonb(leg) - 'trip_id'
                                 ORDER BY leg.from_day, leg.from_slug, leg.to_day, leg.to_slug)
                FROM trip_transport_legs AS leg WHERE leg.trip_id = t.id
            ), '[]'::jsonb)
        ) FROM trip_transport_settings AS settings WHERE settings.trip_id = t.id) AS transport
        """)
        if include_transport
        else sql.SQL("")
    )
    return _read_itinerary(
        db,
        select_extra=sql.SQL(
            ", CASE WHEN t.account_id = %s THEN 'owner' ELSE tc.role END AS access_role"
            ", owner.username AS owner_username"
            """
            , ARRAY(
                SELECT to_char(s.start_time, 'HH24:MI')
                FROM generate_series(1, t.day_count) AS d(day)
                LEFT JOIN trip_day_schedules AS s ON s.trip_id = t.id AND s.day = d.day
                ORDER BY d.day
            ) AS day_start_times
            """
        )
        + transport,
        joins=sql.SQL(
            "JOIN accounts AS owner ON owner.id = t.account_id "
            "LEFT JOIN trip_collaborators AS tc "
            "ON tc.trip_id = t.id AND tc.account_id = %s AND tc.status = 'accepted'"
        ),
        where=sql.SQL("t.id = %s AND (t.account_id = %s OR tc.account_id IS NOT NULL)"),
        parameters=(account_id, account_id, trip_id, account_id),
    )


def get_shared_trip(db: Database, token: str) -> DictRow | None:
    db.prepare_catalog()
    return _read_itinerary(
        db,
        public=True,
        select_extra=sql.SQL(", t.share_budget"),
        joins=sql.SQL(""),
        where=sql.SQL("t.share_token = %s"),
        parameters=(token,),
    )


def _check_owner_access(
    conn: Connection, trip_id: UUID, account_id: int
) -> Literal["ok", "missing", "forbidden"]:
    row = conn.execute(
        "SELECT account_id FROM trips WHERE id = %s FOR UPDATE",
        (trip_id,),
    ).fetchone()
    if row is None:
        return "missing"
    if row[0] == account_id:
        return "ok"
    collab = conn.execute(
        """
        SELECT 1 FROM trip_collaborators
        WHERE trip_id = %s AND account_id = %s AND status = 'accepted'
        """,
        (trip_id, account_id),
    ).fetchone()
    return "forbidden" if collab is not None else "missing"


def get_trip_share(
    db: Database, account_id: int, trip_id: UUID
) -> tuple[ShareAccessResult, tuple[str | None, bool, bool, bool] | None]:
    with db.connection() as conn:
        row = conn.execute(
            """
            SELECT account_id, share_token, share_notes, share_checklist, share_budget
            FROM trips
            WHERE id = %s
            """,
            (trip_id,),
        ).fetchone()
        if row is None:
            return ("missing", None)
        owner_id, share_token, share_notes, share_checklist, share_budget = row
        if owner_id == account_id:
            return ("ok", (share_token, share_notes, share_checklist, share_budget))
        collab = conn.execute(
            """
            SELECT 1 FROM trip_collaborators
            WHERE trip_id = %s AND account_id = %s AND status = 'accepted'
            """,
            (trip_id, account_id),
        ).fetchone()
        return ("forbidden", None) if collab is not None else ("missing", None)


def enable_trip_share(
    db: Database,
    account_id: int,
    trip_id: UUID,
    token: str,
    *,
    share_notes: bool | None = None,
    share_checklist: bool | None = None,
    share_budget: bool | None = None,
) -> tuple[ShareAccessResult, tuple[str, bool, bool, bool] | None]:
    with db.connection() as conn:
        status = _check_owner_access(conn, trip_id, account_id)
        if status != "ok":
            return (status, None)
        row = conn.execute(
            """
            UPDATE trips
            SET share_token = COALESCE(share_token, %s),
                share_notes = COALESCE(%s, share_notes),
                share_checklist = COALESCE(%s, share_checklist),
                share_budget = COALESCE(%s, share_budget)
            WHERE id = %s AND account_id = %s
            RETURNING share_token, share_notes, share_checklist, share_budget
            """,
            (token, share_notes, share_checklist, share_budget, trip_id, account_id),
        ).fetchone()
        return ("missing", None) if row is None else ("ok", (row[0], row[1], row[2], row[3]))


def disable_trip_share(db: Database, account_id: int, trip_id: UUID) -> ShareAccessResult:
    with db.connection() as conn:
        status = _check_owner_access(conn, trip_id, account_id)
        if status != "ok":
            return status
        conn.execute(
            """
            UPDATE trips
            SET share_token = NULL, share_notes = false,
                share_checklist = false, share_budget = false
            WHERE id = %s AND account_id = %s
            """,
            (trip_id, account_id),
        )
        return "ok"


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
    day_start_times: Sequence[str | None] | None = None,
    checklist: Sequence[TripChecklistItem] | None = None,
) -> UpdateResult:
    with db.connection() as conn:
        row = conn.execute(
            "SELECT revision, account_id, start_date FROM trips WHERE id = %s FOR UPDATE",
            (trip_id,),
        ).fetchone()
        if row is None:
            return "missing"
        current_revision, owner_id, current_start_date = row
        access = _trip_edit_access(conn, trip_id, owner_id, account_id)
        if access != "ok":
            return access
        if current_revision != revision:
            return "stale"

        destinations = _resolve_destinations(conn, days)
        if destinations is None:
            return "unknown_destination"

        next_start_date = start_date if update_start_date else current_start_date
        conn.execute(
            """
            UPDATE trips SET title = %s, day_count = %s, start_date = %s,
                             revision = revision + 1, updated_at = now()
            WHERE id = %s
            """,
            (title, len(days), next_start_date, trip_id),
        )
        durations = {
            (day, destination_id): minutes
            for day, destination_id, minutes in conn.execute(
                """
                SELECT day, destination_id, visit_duration_minutes
                FROM trip_stops WHERE trip_id = %s AND visit_duration_minutes IS NOT NULL
                """,
                (trip_id,),
            )
        }
        conn.execute("DELETE FROM trip_stops WHERE trip_id = %s", (trip_id,))
        _insert_stops(conn, trip_id, days, destinations, durations)
        if day_start_times is not None:
            conn.execute("DELETE FROM trip_day_schedules WHERE trip_id = %s", (trip_id,))
            _insert_day_starts(conn, trip_id, day_start_times)
        else:
            conn.execute(
                "DELETE FROM trip_day_schedules WHERE trip_id = %s AND day > %s",
                (trip_id, len(days)),
            )
        conn.execute(
            """
            DELETE FROM trip_transport_legs AS leg WHERE leg.trip_id = %s
            AND NOT EXISTS (
                SELECT 1 FROM (SELECT s.day AS from_day, d.slug AS from_slug,
                       lead(s.day) OVER itinerary AS to_day, lead(d.slug) OVER itinerary AS to_slug
                FROM trip_stops AS s JOIN destinations AS d ON d.id = s.destination_id
                WHERE s.trip_id = %s WINDOW itinerary AS (ORDER BY s.day, s.position)) AS adjacent
                WHERE (leg.from_day, leg.from_slug, leg.to_day, leg.to_slug) =
                      (adjacent.from_day, adjacent.from_slug, adjacent.to_day, adjacent.to_slug)
            )
            """,
            (trip_id, trip_id),
        )
        if checklist is not None:
            conn.execute("DELETE FROM trip_checklist_items WHERE trip_id = %s", (trip_id,))
            _insert_checklist(conn, trip_id, checklist)
        return "updated"


def _trip_edit_access(
    conn: Connection, trip_id: UUID, owner_id: int, account_id: int
) -> Literal["ok", "missing", "forbidden"]:
    if owner_id == account_id:
        return "ok"
    collab = conn.execute(
        """
        SELECT role FROM trip_collaborators
        WHERE trip_id = %s AND account_id = %s AND status = 'accepted'
        """,
        (trip_id, account_id),
    ).fetchone()
    if collab is None:
        return "missing"
    return "ok" if collab[0] == "editor" else "forbidden"


def replace_transport(
    db: Database, account_id: int, trip_id: UUID, update: TransportUpdate
) -> Literal["updated", "missing", "forbidden", "stale", "invalid_leg"]:
    with db.connection() as conn:
        row = conn.execute(
            "SELECT revision, account_id FROM trips WHERE id = %s FOR UPDATE",
            (trip_id,),
        ).fetchone()
        if row is None:
            return "missing"
        access = _trip_edit_access(conn, trip_id, row[1], account_id)
        if access != "ok":
            return access
        if row[0] != update.revision:
            return "stale"
        adjacent = conn.execute(
            """
            SELECT s.day AS from_day, d.slug AS from_slug,
                       lead(s.day) OVER itinerary AS to_day, lead(d.slug) OVER itinerary AS to_slug
                FROM trip_stops AS s JOIN destinations AS d ON d.id = s.destination_id
                WHERE s.trip_id = %s WINDOW itinerary AS (ORDER BY s.day, s.position)
            """,
            (trip_id,),
        ).fetchall()
        if {leg.key for leg in update.overrides} - set(adjacent):
            return "invalid_leg"
        conn.execute(
            """
            INSERT INTO trip_transport_settings
                (trip_id, mode, vehicle_name, fuel_type, efficiency, energy_price, travelers,
                 tolls, parking)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (trip_id) DO UPDATE SET
                mode = EXCLUDED.mode, vehicle_name = EXCLUDED.vehicle_name,
                fuel_type = EXCLUDED.fuel_type, efficiency = EXCLUDED.efficiency,
                energy_price = EXCLUDED.energy_price, travelers = EXCLUDED.travelers,
                tolls = EXCLUDED.tolls, parking = EXCLUDED.parking
            """,
            (
                trip_id,
                update.mode,
                update.vehicle_name,
                update.fuel_type,
                update.efficiency,
                update.energy_price,
                update.travelers,
                update.tolls,
                update.parking,
            ),
        )
        conn.execute("DELETE FROM trip_transport_legs WHERE trip_id = %s", (trip_id,))
        if update.overrides:
            with conn.cursor() as cursor:
                cursor.executemany(
                    """
                    INSERT INTO trip_transport_legs
                        (trip_id, from_day, from_slug, to_day, to_slug, mode, distance_km,
                         duration_minutes, fare_per_person)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    [
                        (
                            trip_id,
                            *leg.key,
                            leg.mode,
                            leg.distance_km,
                            leg.duration_minutes,
                            leg.fare_per_person,
                        )
                        for leg in update.overrides
                    ],
                )
        conn.execute(
            "UPDATE trips SET revision = revision + 1, updated_at = now() WHERE id = %s",
            (trip_id,),
        )
        return "updated"


def delete_trip(db: Database, account_id: int, trip_id: UUID) -> DeleteResult:
    with db.connection() as conn:
        status = _check_owner_access(conn, trip_id, account_id)
        if status != "ok":
            return status
        conn.execute("DELETE FROM trips WHERE id = %s AND account_id = %s", (trip_id, account_id))
        return "deleted"


def list_invitations(db: Database, account_id: int) -> list[DictRow]:
    with db.connection() as conn, conn.cursor(row_factory=dict_row) as cursor:
        return cursor.execute(
            """
            SELECT tc.trip_id, t.title, t.day_count, t.start_date,
                   (SELECT count(*) FROM trip_stops AS s WHERE s.trip_id = t.id) AS stop_count,
                   owner.username AS owner_username, tc.role, tc.created_at
            FROM trip_collaborators AS tc
            JOIN trips AS t ON t.id = tc.trip_id
            JOIN accounts AS owner ON owner.id = t.account_id
            WHERE tc.account_id = %s AND tc.status = 'pending'
            ORDER BY tc.created_at DESC, tc.trip_id
            """,
            (account_id,),
        ).fetchall()


def accept_invitation(db: Database, account_id: int, trip_id: UUID) -> bool:
    with db.connection() as conn:
        return (
            conn.execute(
                """
                UPDATE trip_collaborators
                SET status = 'accepted', accepted_at = COALESCE(accepted_at, now())
                WHERE trip_id = %s AND account_id = %s
                """,
                (trip_id, account_id),
            ).rowcount
            == 1
        )


def remove_membership(db: Database, account_id: int, trip_id: UUID) -> bool:
    with db.connection() as conn:
        return (
            conn.execute(
                "DELETE FROM trip_collaborators WHERE trip_id = %s AND account_id = %s",
                (trip_id, account_id),
            ).rowcount
            == 1
        )


def list_collaborators(
    db: Database, account_id: int, trip_id: UUID
) -> tuple[CollaboratorListResult, list[DictRow]]:
    with db.connection() as conn, conn.cursor(row_factory=dict_row) as cursor:
        status = _check_owner_access(conn, trip_id, account_id)
        if status != "ok":
            return (status, [])
        rows = cursor.execute(
            """
            SELECT a.username, tc.role, tc.status, tc.created_at
            FROM trip_collaborators AS tc
            JOIN accounts AS a ON a.id = tc.account_id
            WHERE tc.trip_id = %s
            ORDER BY tc.created_at ASC, a.username ASC
            """,
            (trip_id,),
        ).fetchall()
        return ("ok", rows)


def invite_collaborator(
    db: Database, account_id: int, trip_id: UUID, *, username: str, role: str
) -> tuple[InviteResult, DictRow | None]:
    with db.connection() as conn, conn.cursor(row_factory=dict_row) as cursor:
        status = _check_owner_access(conn, trip_id, account_id)
        if status != "ok":
            return (status, None)
        target = cursor.execute(
            "SELECT id, username FROM accounts WHERE username = %s",
            (username,),
        ).fetchone()
        if target is None:
            return ("account_not_found", None)
        if target["id"] == account_id:
            return ("self_invite", None)
        count_row = conn.execute(
            "SELECT count(*) FROM trip_collaborators WHERE trip_id = %s",
            (trip_id,),
        ).fetchone()
        if count_row is not None and count_row[0] >= MAX_COLLABORATORS_PER_TRIP:
            return ("limit_reached", None)
        inserted = cursor.execute(
            """
            INSERT INTO trip_collaborators (trip_id, account_id, role, status, invited_by)
            VALUES (%s, %s, %s, 'pending', %s)
            ON CONFLICT (trip_id, account_id) DO NOTHING
            RETURNING role, status, created_at
            """,
            (trip_id, target["id"], role, account_id),
        ).fetchone()
        if inserted is None:
            return ("duplicate", None)
        inserted["username"] = target["username"]
        return ("created", inserted)


def update_collaborator_role(
    db: Database, account_id: int, trip_id: UUID, *, username: str, role: str
) -> tuple[RoleUpdateResult, DictRow | None]:
    with db.connection() as conn, conn.cursor(row_factory=dict_row) as cursor:
        status = _check_owner_access(conn, trip_id, account_id)
        if status != "ok":
            return (status, None)
        updated = cursor.execute(
            """
            UPDATE trip_collaborators AS tc
            SET role = %s
            FROM accounts AS a
            WHERE tc.trip_id = %s AND tc.account_id = a.id AND a.username = %s
            RETURNING a.username, tc.role, tc.status, tc.created_at
            """,
            (role, trip_id, username),
        ).fetchone()
        if updated is None:
            return ("collaborator_missing", None)
        return ("updated", updated)


def revoke_collaborator(
    db: Database, account_id: int, trip_id: UUID, *, username: str
) -> RevokeResult:
    with db.connection() as conn:
        status = _check_owner_access(conn, trip_id, account_id)
        if status != "ok":
            return status
        deleted = conn.execute(
            """
            DELETE FROM trip_collaborators AS tc
            USING accounts AS a
            WHERE tc.trip_id = %s AND tc.account_id = a.id AND a.username = %s
            """,
            (trip_id, username),
        ).rowcount
        return "revoked" if deleted == 1 else "collaborator_missing"
