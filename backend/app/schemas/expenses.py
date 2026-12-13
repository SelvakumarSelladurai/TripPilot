from datetime import datetime
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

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

    split_type: Literal["equal", "exact", "percentage"] = "equal"
    shares: list[Annotated[int, Field(strict=True, ge=0, le=99_999_999_999)]] | None = Field(
        default=None,
        max_length=50,
        description="Participant order, in paise or hundredths of a percent",
    )

    @model_validator(mode="after")
    def validate_split(self) -> Self:
        if self.split_type == "equal":
            if self.shares is not None:
                raise ValueError("Equal splits cannot specify shares")
        else:
            expected = self.amount_paise if self.split_type == "exact" else 10_000
            if (
                self.shares is None
                or len(self.shares) != len(self.participants)
                or sum(self.shares) != expected
            ):
                raise ValueError("Shares must cover every participant and total the full amount")
        return self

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


class Transfer(BaseModel):
    model_config = ConfigDict(extra="forbid")
    sender: Name
    recipient: Name
    amount_paise: int = Field(strict=True, ge=1, le=19_999_999_999_800)


class Repayment(Transfer):
    id: UUID
    recorded_at: datetime


class RepaymentChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    revision: int = Field(strict=True, ge=1)
    record: Transfer | None = None
    undo: UUID | None = None

    @model_validator(mode="after")
    def one_action(self) -> Self:
        if (self.record is None) == (self.undo is None):
            raise ValueError("Select one repayment action")
        return self


class Ledger(ExpensePlan):
    repayments: list[Repayment] = Field(default_factory=list)


class ExpenseSummary(Ledger):
    suggestions: list[Transfer]
    spent_paise: int
    category_paise: dict[Category, int]
    balances_paise: dict[str, int]
