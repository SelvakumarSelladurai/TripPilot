from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, Response

from app.api.account_access import AccountRoute, CurrentAccountDep, require_auth_header
from app.api.deps import DatabaseDep, SettingsDep
from app.schemas.buddy import (
    BuddyConversationDetail,
    BuddyConversationSummary,
    BuddyCreateConversation,
    BuddyCreateTurn,
    BuddyRenameConversation,
    BuddyTurnResult,
)
from app.services import buddy_conversations as service

router = APIRouter(
    prefix="/buddy/conversations",
    tags=["travel buddy"],
    route_class=AccountRoute,
)


@router.get("", summary="List the signed-in account’s saved Travel Buddy conversations")
def list_conversations(
    db: DatabaseDep, account: CurrentAccountDep
) -> list[BuddyConversationSummary]:
    return service.list_conversations(db, account.id)


@router.post(
    "",
    status_code=201,
    summary="Start a saved Travel Buddy conversation and persist its first turn",
    dependencies=[Depends(require_auth_header)],
)
async def create_conversation(
    body: BuddyCreateConversation,
    request: Request,
    response: Response,
    db: DatabaseDep,
    account: CurrentAccountDep,
    settings: SettingsDep,
) -> BuddyTurnResult:
    status, result = await service.create_conversation_turn(
        db, account.id, body, settings, is_disconnected=request.is_disconnected
    )
    if status == "forbidden":
        raise HTTPException(404, "Conversation not found")
    if status == "disconnected" or result is None:
        raise HTTPException(499, "Client closed request")
    response.status_code = 201 if status == "created" else 200
    return result


@router.get("/{conversation_id}", summary="Get a saved Travel Buddy conversation and its turns")
def get_conversation(
    conversation_id: UUID, db: DatabaseDep, account: CurrentAccountDep
) -> BuddyConversationDetail:
    conversation = service.get_conversation(db, account.id, conversation_id)
    if conversation is None:
        raise HTTPException(404, "Conversation not found")
    return conversation


@router.post(
    "/{conversation_id}/turns",
    summary="Send a turn in a saved Travel Buddy conversation and persist the completed answer",
    dependencies=[Depends(require_auth_header)],
)
async def add_turn(
    conversation_id: UUID,
    body: BuddyCreateTurn,
    request: Request,
    db: DatabaseDep,
    account: CurrentAccountDep,
    settings: SettingsDep,
) -> BuddyTurnResult:
    status, result = await service.add_conversation_turn(
        db, account.id, conversation_id, body, settings, is_disconnected=request.is_disconnected
    )
    if status == "missing":
        raise HTTPException(404, "Conversation not found")
    if status == "limit":
        raise HTTPException(422, "This conversation reached its turn limit. Start a new chat.")
    if status == "disconnected" or result is None:
        raise HTTPException(499, "Client closed request")
    return result


@router.patch(
    "/{conversation_id}",
    summary="Rename a saved Travel Buddy conversation",
    dependencies=[Depends(require_auth_header)],
)
def rename_conversation(
    conversation_id: UUID,
    body: BuddyRenameConversation,
    db: DatabaseDep,
    account: CurrentAccountDep,
) -> BuddyConversationSummary:
    updated = service.rename_conversation(db, account.id, conversation_id, body.title)
    if updated is None:
        raise HTTPException(404, "Conversation not found")
    return updated


@router.delete(
    "/{conversation_id}",
    status_code=204,
    response_class=Response,
    summary="Delete a saved Travel Buddy conversation",
    dependencies=[Depends(require_auth_header)],
)
def delete_conversation(conversation_id: UUID, db: DatabaseDep, account: CurrentAccountDep) -> None:
    if not service.delete_conversation(db, account.id, conversation_id):
        raise HTTPException(404, "Conversation not found")
