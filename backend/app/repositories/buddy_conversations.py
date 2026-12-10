"""Account-scoped Travel Buddy conversation persistence."""

from typing import Any, Literal
from uuid import UUID

from psycopg import Connection
from psycopg.rows import DictRow, dict_row
from psycopg.types.json import Jsonb

from app.db.database import Database

ExistingTurnLookup = Literal["found", "forbidden", "none"]
AddTurnStatus = Literal["ok", "missing", "limit"]


def _turn_count(conn: Connection, conversation_id: UUID) -> int:
    row = conn.execute(
        "SELECT count(*) FROM buddy_turns WHERE conversation_id = %s", (conversation_id,)
    ).fetchone()
    return int(row[0]) if row else 0


def _select_turn(conn: Connection, conversation_id: UUID, turn_id: UUID) -> DictRow | None:
    with conn.cursor(row_factory=dict_row) as cursor:
        return cursor.execute(
            """
            SELECT id, position, request_payload AS request, response_payload AS answer, created_at
            FROM buddy_turns
            WHERE conversation_id = %s AND id = %s
            """,
            (conversation_id, turn_id),
        ).fetchone()


def list_conversations(db: Database, account_id: int) -> list[DictRow]:
    with db.connection() as conn, conn.cursor(row_factory=dict_row) as cursor:
        return cursor.execute(
            """
            SELECT c.id, c.title, c.updated_at,
                   (SELECT count(*) FROM buddy_turns AS t WHERE t.conversation_id = c.id)
                       AS turn_count
            FROM buddy_conversations AS c
            WHERE c.account_id = %s
            ORDER BY c.updated_at DESC, c.id
            """,
            (account_id,),
        ).fetchall()


def get_conversation(db: Database, account_id: int, conversation_id: UUID) -> DictRow | None:
    with db.connection() as conn, conn.cursor(row_factory=dict_row) as cursor:
        return cursor.execute(
            """
            SELECT c.id, c.title, c.created_at, c.updated_at,
                   (SELECT count(*) FROM buddy_turns AS t WHERE t.conversation_id = c.id)
                       AS turn_count,
                   COALESCE((
                       SELECT jsonb_agg(
                           jsonb_build_object(
                               'id', t.id,
                               'position', t.position,
                               'request', t.request_payload,
                               'answer', t.response_payload,
                               'created_at', t.created_at
                           ) ORDER BY t.position
                       )
                       FROM buddy_turns AS t
                       WHERE t.conversation_id = c.id
                   ), '[]'::jsonb) AS turns
            FROM buddy_conversations AS c
            WHERE c.id = %s AND c.account_id = %s
            """,
            (conversation_id, account_id),
        ).fetchone()


def find_existing_turn(
    db: Database, account_id: int, conversation_id: UUID, turn_id: UUID | None
) -> tuple[ExistingTurnLookup, DictRow | None, DictRow | None]:
    with db.connection() as conn, conn.cursor(row_factory=dict_row) as cursor:
        conv = cursor.execute(
            "SELECT id, account_id, title, updated_at FROM buddy_conversations WHERE id = %s",
            (conversation_id,),
        ).fetchone()
        if conv is None:
            return ("none", None, None)
        if conv["account_id"] != account_id:
            return ("forbidden", None, None)
        if turn_id is None:
            return ("none", None, None)
        turn = _select_turn(conn, conversation_id, turn_id)
        if turn is None:
            return ("none", None, None)
        summary: DictRow = {
            "id": conv["id"],
            "title": conv["title"],
            "turn_count": _turn_count(conn, conversation_id),
            "updated_at": conv["updated_at"],
        }
        return ("found", summary, turn)


def check_turn_target(
    db: Database, account_id: int, conversation_id: UUID, turn_id: UUID | None, max_turns: int
) -> tuple[Literal["ready", "existing", "missing", "limit"], DictRow | None, DictRow | None]:
    with db.connection() as conn, conn.cursor(row_factory=dict_row) as cursor:
        conv = cursor.execute(
            """
            SELECT id, title, updated_at
            FROM buddy_conversations
            WHERE id = %s AND account_id = %s
            """,
            (conversation_id, account_id),
        ).fetchone()
        if conv is None:
            return ("missing", None, None)
        count = _turn_count(conn, conversation_id)
        if turn_id is not None:
            existing = _select_turn(conn, conversation_id, turn_id)
            if existing is not None:
                summary: DictRow = {
                    "id": conv["id"],
                    "title": conv["title"],
                    "turn_count": count,
                    "updated_at": conv["updated_at"],
                }
                return ("existing", summary, existing)
        if count >= max_turns:
            return ("limit", None, None)
        return ("ready", None, None)


def save_new_conversation_turn(
    db: Database,
    *,
    account_id: int,
    conversation_id: UUID,
    title: str,
    turn_id: UUID,
    request_payload: dict[str, Any],
    response_payload: dict[str, Any],
) -> tuple[bool, DictRow | None, DictRow | None]:
    with db.connection() as conn, conn.cursor(row_factory=dict_row) as cursor:
        cursor.execute(
            """
            INSERT INTO buddy_conversations (id, account_id, title)
            VALUES (%s, %s, %s)
            ON CONFLICT (id) DO NOTHING
            """,
            (conversation_id, account_id, title),
        )
        conv = cursor.execute(
            """
            SELECT id, account_id, title, updated_at
            FROM buddy_conversations
            WHERE id = %s
            FOR UPDATE
            """,
            (conversation_id,),
        ).fetchone()
        if conv is None or conv["account_id"] != account_id:
            return (False, None, None)

        existing = _select_turn(conn, conversation_id, turn_id)
        if existing is not None:
            summary: DictRow = {
                "id": conv["id"],
                "title": conv["title"],
                "turn_count": _turn_count(conn, conversation_id),
                "updated_at": conv["updated_at"],
            }
            return (False, summary, existing)

        pos_row = conn.execute(
            "SELECT COALESCE(MAX(position), 0) + 1 FROM buddy_turns WHERE conversation_id = %s",
            (conversation_id,),
        ).fetchone()
        position = int(pos_row[0]) if pos_row else 1
        turn = cursor.execute(
            """
            INSERT INTO buddy_turns (
                conversation_id, id, position, request_payload, response_payload
            )
            VALUES (%s, %s, %s, %s, %s)
            RETURNING id, position, request_payload AS request,
                      response_payload AS answer, created_at
            """,
            (conversation_id, turn_id, position, Jsonb(request_payload), Jsonb(response_payload)),
        ).fetchone()
        updated = conn.execute(
            "UPDATE buddy_conversations SET updated_at = now() WHERE id = %s RETURNING updated_at",
            (conversation_id,),
        ).fetchone()
        summary = {
            "id": conv["id"],
            "title": conv["title"],
            "turn_count": _turn_count(conn, conversation_id),
            "updated_at": updated[0] if updated else conv["updated_at"],
        }
        return (True, summary, turn)


def add_turn(
    db: Database,
    *,
    account_id: int,
    conversation_id: UUID,
    turn_id: UUID,
    request_payload: dict[str, Any],
    response_payload: dict[str, Any],
    max_turns: int,
) -> tuple[AddTurnStatus, DictRow | None, DictRow | None]:
    with db.connection() as conn, conn.cursor(row_factory=dict_row) as cursor:
        conv = cursor.execute(
            """
            SELECT id, title, updated_at
            FROM buddy_conversations
            WHERE id = %s AND account_id = %s
            FOR UPDATE
            """,
            (conversation_id, account_id),
        ).fetchone()
        if conv is None:
            return ("missing", None, None)

        existing = _select_turn(conn, conversation_id, turn_id)
        if existing is not None:
            summary: DictRow = {
                "id": conv["id"],
                "title": conv["title"],
                "turn_count": _turn_count(conn, conversation_id),
                "updated_at": conv["updated_at"],
            }
            return ("ok", summary, existing)

        stats = conn.execute(
            """
            SELECT count(*), COALESCE(MAX(position), 0)
            FROM buddy_turns
            WHERE conversation_id = %s
            """,
            (conversation_id,),
        ).fetchone()
        count = int(stats[0]) if stats else 0
        max_pos = int(stats[1]) if stats else 0
        if count >= max_turns:
            return ("limit", None, None)

        turn = cursor.execute(
            """
            INSERT INTO buddy_turns (
                conversation_id, id, position, request_payload, response_payload
            )
            VALUES (%s, %s, %s, %s, %s)
            RETURNING id, position, request_payload AS request,
                      response_payload AS answer, created_at
            """,
            (
                conversation_id,
                turn_id,
                max_pos + 1,
                Jsonb(request_payload),
                Jsonb(response_payload),
            ),
        ).fetchone()
        updated = conn.execute(
            "UPDATE buddy_conversations SET updated_at = now() WHERE id = %s RETURNING updated_at",
            (conversation_id,),
        ).fetchone()
        summary = {
            "id": conv["id"],
            "title": conv["title"],
            "turn_count": count + 1,
            "updated_at": updated[0] if updated else conv["updated_at"],
        }
        return ("ok", summary, turn)


def rename_conversation(
    db: Database, account_id: int, conversation_id: UUID, title: str
) -> DictRow | None:
    with db.connection() as conn, conn.cursor(row_factory=dict_row) as cursor:
        return cursor.execute(
            """
            UPDATE buddy_conversations
            SET title = %s, updated_at = now()
            WHERE id = %s AND account_id = %s
            RETURNING id, title, updated_at,
                      (SELECT count(*) FROM buddy_turns AS t
                       WHERE t.conversation_id = buddy_conversations.id)
                          AS turn_count
            """,
            (title, conversation_id, account_id),
        ).fetchone()


def delete_conversation(db: Database, account_id: int, conversation_id: UUID) -> bool:
    with db.connection() as conn:
        return (
            conn.execute(
                "DELETE FROM buddy_conversations WHERE id = %s AND account_id = %s",
                (conversation_id, account_id),
            ).rowcount
            == 1
        )
