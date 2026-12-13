from collections import Counter
from uuid import UUID

from app.db.database import Database
from app.repositories import expenses
from app.schemas.expenses import Category, ExpensePlan, ExpenseSummary


def summarize(plan: ExpensePlan) -> ExpenseSummary:
    categories: Counter[Category] = Counter()
    balances: Counter[str] = Counter()
    names: dict[str, str] = {}
    for item in plan.expenses:
        categories[item.category] += item.amount_paise
        payer = names.setdefault(item.payer.casefold(), item.payer)
        balances[payer] += item.amount_paise
        share, remainder = divmod(item.amount_paise, len(item.participants))
        for index, person in enumerate(item.participants):
            name = names.setdefault(person.casefold(), person)
            balances[name] -= share + int(index < remainder)
    return ExpenseSummary(
        **plan.model_dump(),
        spent_paise=categories.total(),
        category_paise=dict(categories),
        balances_paise=dict(balances),
    )


def get_summary(db: Database, account_id: int, trip_id: UUID) -> ExpenseSummary | None:
    plan = expenses.get_plan(db, account_id, trip_id)
    return summarize(plan) if plan else None


def update_summary(
    db: Database, account_id: int, trip_id: UUID, plan: ExpensePlan
) -> ExpenseSummary | None:
    if not expenses.save_plan(db, account_id, trip_id, plan):
        return None
    return summarize(plan.model_copy(update={"revision": plan.revision + 1}))
