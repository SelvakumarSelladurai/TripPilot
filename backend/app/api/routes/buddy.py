from fastapi import APIRouter

from app.api.deps import DatabaseDep, SettingsDep
from app.schemas.buddy import BuddyRequest, BuddyResponse
from app.schemas.destinations import DestinationError
from app.services.buddy import answer_question

router = APIRouter(prefix="/buddy", tags=["travel buddy"])


@router.post(
    "/chat",
    summary="Answer a question using the destination catalog",
    responses={503: {"model": DestinationError, "description": "Destination catalog unavailable"}},
)
async def chat(request: BuddyRequest, db: DatabaseDep, settings: SettingsDep) -> BuddyResponse:
    return await answer_question(db, request, settings)
