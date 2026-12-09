"""Persist bookmarks and read the current catalog details for each saved place."""

from psycopg.rows import DictRow, dict_row

from app.db.database import Database


def list_saved_destinations(db: Database, account_id: int) -> list[DictRow]:
    with db.connection() as conn, conn.cursor(row_factory=dict_row) as cursor:
        return cursor.execute(
            """
            SELECT d.slug, d.name_en, d.name_ta, d.state, d.district, d.description
            FROM saved_destinations AS s
            JOIN destinations AS d ON d.id = s.destination_id
            WHERE s.account_id = %s
            ORDER BY s.saved_at DESC, d.slug
            """,
            (account_id,),
        ).fetchall()


def save_destination(db: Database, account_id: int, slug: str) -> bool:
    with db.connection() as conn:
        row = conn.execute(
            """
            WITH destination AS (
                SELECT id FROM destinations WHERE slug = %s FOR KEY SHARE
            ), saved AS (
                INSERT INTO saved_destinations (account_id, destination_id)
                SELECT %s, id FROM destination
                ON CONFLICT (account_id, destination_id) DO NOTHING
            )
            SELECT EXISTS (SELECT 1 FROM destination)
            """,
            (slug, account_id),
        ).fetchone()
        return bool(row and row[0])


def remove_destination(db: Database, account_id: int, slug: str) -> None:
    with db.connection() as conn:
        conn.execute(
            """
            DELETE FROM saved_destinations AS s USING destinations AS d
            WHERE s.account_id = %s AND s.destination_id = d.id AND d.slug = %s
            """,
            (account_id, slug),
        )
