from collections import Counter
from uuid import UUID

from app.db.database import Database
from app.repositories import expenses
from app.schemas.expenses import (
    Category,
    Expense,
    ExpensePlan,
    ExpenseSummary,
    Ledger,
    RepaymentChange,
    Transfer,
)


class InvalidRepayment(Exception):
    pass


def allocate(item: Expense) -> list[int]:
    if item.shares is None:
        share, remainder = divmod(item.amount_paise, len(item.participants))
        return [share + int(i < remainder) for i in range(len(item.participants))]
    if item.split_type == "exact":
        return item.shares
    # Largest remainders receive spare paise. Stable sorting breaks ties in input order.
    products = [item.amount_paise * weight for weight in item.shares]
    amounts = [value // 10_000 for value in products]
    order = sorted(range(len(products)), key=lambda i: products[i] % 10_000, reverse=True)
    for i in order[: item.amount_paise - sum(amounts)]:
        amounts[i] += 1
    return amounts


def suggest(balances: Counter[str]) -> list[Transfer]:
    debtors = sorted((value, name) for name, value in balances.items() if value < 0)
    creditors = sorted((-value, name) for name, value in balances.items() if value > 0)
    result = []
    index = 0
    for debt, sender in debtors:
        while debt < 0:
            credit, recipient = creditors[index]
            amount = min(-debt, -credit)
            result.append(Transfer(sender=sender, recipient=recipient, amount_paise=amount))
            debt += amount
            if credit + amount == 0:
                index += 1
            else:
                creditors[index] = (credit + amount, recipient)
    return result


def summarize(plan: Ledger) -> ExpenseSummary:
    categories: Counter[Category] = Counter()
    balances: Counter[str] = Counter()
    names: dict[str, str] = {}

    def canonical(name: str) -> str:
        return names.setdefault(name.casefold(), name)

    for item in plan.expenses:
        categories[item.category] += item.amount_paise
        balances[canonical(item.payer)] += item.amount_paise
        for person, amount in zip(item.participants, allocate(item), strict=True):
            balances[canonical(person)] -= amount
    for payment in plan.repayments:
        balances[canonical(payment.sender)] += payment.amount_paise
        balances[canonical(payment.recipient)] -= payment.amount_paise
    return ExpenseSummary(
        **plan.model_dump(),
        spent_paise=categories.total(),
        category_paise=dict(categories),
        balances_paise=dict(balances),
        suggestions=suggest(balances),
    )


def get_summary(db: Database, account_id: int, trip_id: UUID) -> ExpenseSummary | None:
    plan = expenses.get_plan(db, account_id, trip_id)
    return summarize(plan) if plan else None


def validate_payment(plan: Ledger, change: RepaymentChange) -> None:
    if payment := change.record:
        balances = summarize(plan).balances_paise
        limit = min(-balances.get(payment.sender, 0), balances.get(payment.recipient, 0))
        if payment.amount_paise > limit or len(plan.repayments) >= 500:
            raise InvalidRepayment
    elif not any(p.id == change.undo for p in plan.repayments):
        raise InvalidRepayment


def update_summary(
    db: Database, account_id: int, trip_id: UUID, plan: ExpensePlan | RepaymentChange
) -> ExpenseSummary | None:
    with expenses.edit_ledger(db, account_id, trip_id, plan.revision) as conn:
        if conn is None:
            return None
        if isinstance(plan, RepaymentChange):
            validate_payment(expenses.read_ledger(conn, trip_id), plan)
            expenses.change_repayment(conn, trip_id, plan)
        else:
            expenses.save_plan(conn, trip_id, plan)
        return summarize(expenses.finish_update(conn, trip_id))
