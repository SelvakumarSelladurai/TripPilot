from typing import Annotated

from pydantic import BaseModel, Field, SecretStr, StringConstraints, field_validator


class Credentials(BaseModel):
    username: Annotated[str, StringConstraints(strip_whitespace=True)]
    password: SecretStr = Field(min_length=1, max_length=128)

    @field_validator("username")
    @classmethod
    def validate_username(cls, value: str) -> str:
        if (
            not 3 <= len(value) <= 32
            or not value.isascii()
            or not value.replace("_", "a").isalnum()
        ):
            raise ValueError("Use 3 to 32 ASCII letters, digits, or underscores")
        return value.lower()


class Registration(Credentials):
    password: SecretStr = Field(min_length=15, max_length=128)


class Account(BaseModel):
    username: str
