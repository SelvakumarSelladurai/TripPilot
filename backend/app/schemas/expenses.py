from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

Category = Literal["Transport", "Stay", "Food", "Activities", "Other"]
Name = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, min_length=1, max_length=40, pattern=r"^[^,\x00-\x1f]+$"
    ),
]


class Expense(BaseModel):
    model_config = ConfigDict(extra="forbid")

    label: str = Field(min_length=1, max_length=100, pattern=r"^[^\x00-\x1f]+$")
    category: Category
    amount_paise: int = Field(strict=True, ge=1, le=99_999_999_999)
    payer: Name
    participants: list[Name] = Field(min_length=1, max_length=50)

    @field_validator("label")
    @classmethod
    def clean_label(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Enter an expense name")
        return value.strip()

    @field_validator("participants")
    @classmethod
    def unique_people(cls, names: list[str]) -> list[str]:
        if len({name.casefold() for name in names}) != len(names):
            raise ValueError("Duplicate traveler")
        return names


class ExpensePlan(BaseModel):
    model_config = ConfigDict(extra="forbid")

    revision: int = Field(strict=True, ge=1)
    budget_paise: int | None = Field(strict=True, ge=0, le=99_999_999_999)
    expenses: list[Expense] = Field(max_length=200)


class ExpenseSummary(ExpensePlan):
    spent_paise: int
    category_paise: dict[Category, int]
    balances_paise: dict[str, int]
