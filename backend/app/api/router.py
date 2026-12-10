"""Aggregates every route module; mounted under the API prefix in main.py."""

from fastapi import APIRouter

from app.api.routes import (
    auth,
    buddy,
    buddy_conversations,
    destinations,
    health,
    saved_destinations,
    shared_trips,
    trips,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(destinations.router)
api_router.include_router(buddy.router)
api_router.include_router(buddy_conversations.router)
api_router.include_router(auth.router)
api_router.include_router(saved_destinations.router)
api_router.include_router(trips.router)
api_router.include_router(shared_trips.router)
