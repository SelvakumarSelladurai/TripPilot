from uuid import UUID

from psycopg.rows import dict_row

from app.db.database import Database
from app.schemas.expenses import ExpensePlan


class ReadOnlyTrip(Exception):
    pass


class StaleExpenses(Exception):
    pass


def get_plan(db: Database, account_id: int, trip_id: UUID) -> ExpensePlan | None:
    with db.connection() as conn, conn.cursor(row_factory=dict_row) as cursor:
        # Hold the trip row across both reads to keep the revision and items consistent.
        plan = cursor.execute(
            """
            SELECT expense_revision AS revision, budget_paise FROM trips t
            WHERE id = %s AND (account_id = %s OR EXISTS (
                SELECT 1 FROM trip_collaborators
                WHERE trip_id = t.id AND account_id = %s AND status = 'accepted'
            )) FOR SHARE
            """,
            (trip_id, account_id, account_id),
        ).fetchone()
        if plan is None:
            return None
        plan["expenses"] = cursor.execute(
            """
            SELECT label, category, amount_paise, payer, participants
            FROM trip_expenses WHERE trip_id = %s ORDER BY position
            """,
            (trip_id,),
        ).fetchall()
        return ExpensePlan.model_validate(plan)


def save_plan(db: Database, account_id: int, trip_id: UUID, plan: ExpensePlan) -> bool:
    with db.connection() as conn:
        row = conn.execute(
            "SELECT account_id, expense_revision FROM trips WHERE id = %s FOR UPDATE",
            (trip_id,),
        ).fetchone()
        if row is None:
            return False
        if row[0] != account_id:
            membership = conn.execute(
                """
                SELECT role FROM trip_collaborators
                WHERE trip_id = %s AND account_id = %s AND status = 'accepted' FOR SHARE
                """,
                (trip_id, account_id),
            ).fetchone()
            if membership is None:
                return False
            if membership[0] != "editor":
                raise ReadOnlyTrip
        if row[1] != plan.revision:
            raise StaleExpenses
        conn.execute(
            """
            UPDATE trips SET budget_paise = %s, expense_revision = expense_revision + 1,
                updated_at = now() WHERE id = %s
            """,
            (plan.budget_paise, trip_id),
        )
        conn.execute("DELETE FROM trip_expenses WHERE trip_id = %s", (trip_id,))
        if plan.expenses:
            with conn.cursor() as cursor:
                cursor.executemany(
                    """
                    INSERT INTO trip_expenses
                        (trip_id, position, label, category, amount_paise, payer, participants)
                    VALUES (%s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        (trip_id, i, e.label, e.category, e.amount_paise, e.payer, e.participants)
                        for i, e in enumerate(plan.expenses, 1)
                    ),
                )
        return True
