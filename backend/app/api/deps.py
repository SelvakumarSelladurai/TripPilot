"""Shared FastAPI dependencies.

Both resolve from ``app.state`` so every request sees the exact objects the app was built with
(which also lets tests inject their own settings and database through ``create_app``).
"""

from typing import Annotated

from fastapi import Depends, Request

from app.core.config import Settings
from app.db.database import Database


def get_app_settings(request: Request) -> Settings:
    return request.app.state.settings


def get_database(request: Request) -> Database:
    return request.app.state.db


SettingsDep = Annotated[Settings, Depends(get_app_settings)]
DatabaseDep = Annotated[Database, Depends(get_database)]
