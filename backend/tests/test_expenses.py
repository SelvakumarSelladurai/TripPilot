from app.schemas.expenses import Expense, Ledger
from app.services.expenses import summarize


def test_combines_multiple_payers_and_keeps_every_paisa():
    taxi = Expense(
        label="Taxi",
        category="Transport",
        payer="Asha",
        participants=["Asha", "Dev", "Sam"],
        amount_paise=100,
    )
    meal = Expense(
        label="Dinner",
        category="Food",
        payer="dev",
        participants=["ASHA", "Sam"],
        amount_paise=101,
    )
    plan = Ledger(revision=1, budget_paise=None, expenses=[taxi, meal, taxi])
    result = summarize(plan)
    assert result.spent_paise == 301
    assert result.category_paise == {"Transport": 200, "Food": 101}
    assert result.balances_paise == {"Asha": 81, "Dev": 35, "Sam": -116}
    assert sum(result.balances_paise.values()) == 0


def test_percentage_rounding_and_suggestions():
    item = Expense(
        label="Ride",
        category="Transport",
        payer="A",
        participants=["A", "B", "C"],
        amount_paise=103,
        split_type="percentage",
        shares=[2500, 2500, 5000],
    )
    result = summarize(Ledger(revision=1, budget_paise=None, expenses=[item]))
    assert result.balances_paise == {"A": 77, "B": -26, "C": -51}
    assert [(p.sender, p.recipient, p.amount_paise) for p in result.suggestions] == [
        ("C", "A", 51),
        ("B", "A", 26),
    ]
