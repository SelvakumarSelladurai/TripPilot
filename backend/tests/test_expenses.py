from app.schemas.expenses import Expense, ExpensePlan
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
    plan = ExpensePlan(revision=1, budget_paise=None, expenses=[taxi, meal, taxi])
    result = summarize(plan)
    assert result.spent_paise == 301
    assert result.category_paise == {"Transport": 200, "Food": 101}
    assert result.balances_paise == {"Asha": 81, "Dev": 35, "Sam": -116}
    assert sum(result.balances_paise.values()) == 0
