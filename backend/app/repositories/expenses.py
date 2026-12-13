from collections.abc import Iterator
from contextlib import contextmanager
from uuid import UUID

from psycopg import Connection
from psycopg.rows import dict_row

from app.db.database import Database
from app.schemas.expenses import ExpensePlan, Ledger, RepaymentChange


class ReadOnlyTrip(Exception):
    pass


class StaleExpenses(Exception):
    pass


def read_ledger(conn: Connection, trip_id: UUID) -> Ledger:
    with conn.cursor(row_factory=dict_row) as cursor:
        plan = cursor.execute(
            "SELECT expense_revision AS revision, budget_paise FROM trips WHERE id = %s",
            (trip_id,),
        ).fetchone()
        assert plan is not None
        plan["expenses"] = cursor.execute(
            """
            SELECT label, category, amount_paise, payer, participants, split_type, shares
            FROM trip_expenses WHERE trip_id = %s ORDER BY position
            """,
            (trip_id,),
        ).fetchall()
        plan["repayments"] = cursor.execute(
            """
            SELECT id, sender, recipient, amount_paise, recorded_at
            FROM trip_repayments WHERE trip_id = %s ORDER BY recorded_at DESC, id
            """,
            (trip_id,),
        ).fetchall()
        return Ledger.model_validate(plan)


def get_plan(db: Database, account_id: int, trip_id: UUID) -> Ledger | None:
    with db.connection() as conn:
        row = conn.execute(
            """
            SELECT id FROM trips t
            WHERE id = %s AND (account_id = %s OR EXISTS (
                SELECT 1 FROM trip_collaborators
                WHERE trip_id = t.id AND account_id = %s AND status = 'accepted'
            )) FOR SHARE
            """,
            (trip_id, account_id, account_id),
        ).fetchone()
        return read_ledger(conn, trip_id) if row else None


@contextmanager
def edit_ledger(
    db: Database, account_id: int, trip_id: UUID, revision: int
) -> Iterator[Connection | None]:
    with db.connection() as conn:
        row = conn.execute(
            "SELECT account_id, expense_revision FROM trips WHERE id = %s FOR UPDATE",
            (trip_id,),
        ).fetchone()
        if row is None:
            yield None
            return
        if row[0] != account_id:
            membership = conn.execute(
                """
                SELECT role FROM trip_collaborators
                WHERE trip_id = %s AND account_id = %s AND status = 'accepted' FOR SHARE
                """,
                (trip_id, account_id),
            ).fetchone()
            if membership is None:
                yield None
                return
            if membership[0] != "editor":
                raise ReadOnlyTrip
        if row[1] != revision:
            raise StaleExpenses
        yield conn


def save_plan(conn: Connection, trip_id: UUID, plan: ExpensePlan) -> None:
    conn.execute("UPDATE trips SET budget_paise = %s WHERE id = %s", (plan.budget_paise, trip_id))
    conn.execute("DELETE FROM trip_expenses WHERE trip_id = %s", (trip_id,))
    if plan.expenses:
        with conn.cursor() as cursor:
            cursor.executemany(
                """
                INSERT INTO trip_expenses
                    (trip_id, position, label, category, amount_paise, payer, participants,
                     split_type, shares)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    (
                        trip_id,
                        i,
                        e.label,
                        e.category,
                        e.amount_paise,
                        e.payer,
                        e.participants,
                        e.split_type,
                        e.shares,
                    )
                    for i, e in enumerate(plan.expenses, 1)
                ),
            )


def change_repayment(conn: Connection, trip_id: UUID, change: RepaymentChange) -> None:
    if payment := change.record:
        conn.execute(
            """
            INSERT INTO trip_repayments (trip_id, sender, recipient, amount_paise)
            VALUES (%s, %s, %s, %s)
            """,
            (trip_id, payment.sender, payment.recipient, payment.amount_paise),
        )
    else:
        conn.execute(
            "DELETE FROM trip_repayments WHERE trip_id = %s AND id = %s",
            (trip_id, change.undo),
        )


def finish_update(conn: Connection, trip_id: UUID) -> Ledger:
    conn.execute(
        """
        UPDATE trips SET expense_revision = expense_revision + 1, updated_at = now()
        WHERE id = %s
        """,
        (trip_id,),
    )
    return read_ledger(conn, trip_id)
