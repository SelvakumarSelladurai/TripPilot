"""Read destination records with their related aliases and ordered highlights."""

from psycopg.rows import DictRow, dict_row

from app.db.database import Database


def find_destinations(
    db: Database, *, query: str | None, slug: str | None, state: str | None
) -> list[DictRow]:
    db.prepare_catalog()
    with db.connection() as conn, conn.cursor(row_factory=dict_row) as cursor:
        return cursor.execute(
            """
            SELECT d.slug, d.name_en, d.name_ta, d.state, d.district, d.description,
                   d.best_time_to_visit,
                   ARRAY(
                       SELECT alias FROM destination_aliases
                       WHERE destination_id = d.id
                       ORDER BY alias
                   ) AS aliases,
                   (
                       SELECT jsonb_object_agg(category, items)
                       FROM (
                           SELECT category, array_agg(content ORDER BY position) AS items
                           FROM destination_highlights
                           WHERE destination_id = d.id
                           GROUP BY category
                       ) AS categories
                   ) AS highlights
            FROM destinations AS d
            CROSS JOIN (SELECT normalize_destination_search(%(query)s) AS term) AS search
            WHERE (%(slug)s::text IS NULL OR d.slug = %(slug)s)
              AND (%(state)s::text IS NULL OR d.state = %(state)s)
              AND (
                  search.term IS NULL
                  OR strpos(normalize_destination_search(d.name_en), search.term) > 0
                  OR strpos(normalize_destination_search(d.name_ta), search.term) > 0
                  OR strpos(d.slug, search.term) > 0
                  OR EXISTS (
                      SELECT 1 FROM destination_aliases AS a
                      WHERE a.destination_id = d.id
                        AND strpos(normalize_destination_search(a.alias), search.term) > 0
                  )
              )
            ORDER BY d.name_en, d.slug
            """,
            {"query": query, "slug": slug, "state": state},
        ).fetchall()
