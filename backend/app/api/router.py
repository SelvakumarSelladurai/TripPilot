"""Aggregates every route module; mounted under the API prefix in main.py."""

from fastapi import APIRouter

from app.api.routes import health

api_router = APIRouter()
api_router.include_router(health.router)
