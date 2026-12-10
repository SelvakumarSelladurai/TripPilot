"""Account-scoped Travel Buddy conversation history and idempotent turn execution."""

from collections.abc import Awaitable, Callable
from typing import Literal
from uuid import UUID, uuid4

from starlette.concurrency import run_in_threadpool

from app.core.config import Settings
from app.db.database import Database
from app.repositories import buddy_conversations as repo
from app.schemas.buddy import (
    BUDDY_MAX_TURNS,
    BUDDY_TITLE_LIMIT,
    BuddyConversationDetail,
    BuddyConversationSummary,
    BuddyCreateConversation,
    BuddyCreateTurn,
    BuddyRequest,
    BuddyTurnResult,
)
from app.services.buddy import answer_question


def derive_title(message: str) -> str:
    collapsed = " ".join(message.split())
    if len(collapsed) <= BUDDY_TITLE_LIMIT:
        return collapsed
    return f"{collapsed[: BUDDY_TITLE_LIMIT - 1].rstrip()}…"


def list_conversations(db: Database, account_id: int) -> list[BuddyConversationSummary]:
    return [
        BuddyConversationSummary.model_validate(row)
        for row in repo.list_conversations(db, account_id)
    ]


def get_conversation(
    db: Database, account_id: int, conversation_id: UUID
) -> BuddyConversationDetail | None:
    row = repo.get_conversation(db, account_id, conversation_id)
    return None if row is None else BuddyConversationDetail.model_validate(row)


async def create_conversation_turn(
    db: Database,
    account_id: int,
    request: BuddyCreateConversation,
    settings: Settings,
    *,
    is_disconnected: Callable[[], Awaitable[bool]] | None = None,
) -> tuple[Literal["created", "existing", "forbidden", "disconnected"], BuddyTurnResult | None]:
    conversation_id = request.id or uuid4()
    turn_id = request.turn_id or uuid4()

    if request.id is not None:
        lookup, existing_summary, existing_turn = await run_in_threadpool(
            repo.find_existing_turn, db, account_id, conversation_id, turn_id
        )
        if lookup == "forbidden":
            return ("forbidden", None)
        if lookup == "found" and existing_summary is not None and existing_turn is not None:
            return (
                "existing",
                BuddyTurnResult.model_validate(
                    {"conversation": existing_summary, "turn": existing_turn}
                ),
            )

    buddy_request = BuddyRequest(
        message=request.message,
        previous_destination_slug=request.previous_destination_slug,
        previous_destination_slugs=request.previous_destination_slugs,
    )
    answer = await answer_question(db, buddy_request, settings)
    if is_disconnected is not None and await is_disconnected():
        return ("disconnected", None)

    title = request.title or derive_title(buddy_request.message)
    created, summary, turn = await run_in_threadpool(
        repo.save_new_conversation_turn,
        db,
        account_id=account_id,
        conversation_id=conversation_id,
        title=title,
        turn_id=turn_id,
        request_payload=buddy_request.model_dump(mode="json", exclude_defaults=True),
        response_payload=answer.model_dump(mode="json", exclude_defaults=True),
    )
    if summary is None or turn is None:
        return ("forbidden", None)
    return (
        "created" if created else "existing",
        BuddyTurnResult.model_validate({"conversation": summary, "turn": turn}),
    )


async def add_conversation_turn(
    db: Database,
    account_id: int,
    conversation_id: UUID,
    request: BuddyCreateTurn,
    settings: Settings,
    *,
    is_disconnected: Callable[[], Awaitable[bool]] | None = None,
) -> tuple[Literal["ok", "missing", "limit", "disconnected"], BuddyTurnResult | None]:
    turn_id = request.turn_id or uuid4()
    target_status, existing_summary, existing_turn = await run_in_threadpool(
        repo.check_turn_target, db, account_id, conversation_id, turn_id, BUDDY_MAX_TURNS
    )
    if target_status == "missing":
        return ("missing", None)
    if target_status == "limit":
        return ("limit", None)
    if target_status == "existing" and existing_summary is not None and existing_turn is not None:
        return (
            "ok",
            BuddyTurnResult.model_validate(
                {"conversation": existing_summary, "turn": existing_turn}
            ),
        )

    buddy_request = BuddyRequest(
        message=request.message,
        previous_destination_slug=request.previous_destination_slug,
        previous_destination_slugs=request.previous_destination_slugs,
    )
    answer = await answer_question(db, buddy_request, settings)
    if is_disconnected is not None and await is_disconnected():
        return ("disconnected", None)

    status, summary, turn = await run_in_threadpool(
        repo.add_turn,
        db,
        account_id=account_id,
        conversation_id=conversation_id,
        turn_id=turn_id,
        request_payload=buddy_request.model_dump(mode="json", exclude_defaults=True),
        response_payload=answer.model_dump(mode="json", exclude_defaults=True),
        max_turns=BUDDY_MAX_TURNS,
    )
    if status != "ok" or summary is None or turn is None:
        return (status, None)
    return ("ok", BuddyTurnResult.model_validate({"conversation": summary, "turn": turn}))


def rename_conversation(
    db: Database, account_id: int, conversation_id: UUID, title: str
) -> BuddyConversationSummary | None:
    row = repo.rename_conversation(db, account_id, conversation_id, title)
    return None if row is None else BuddyConversationSummary.model_validate(row)


def delete_conversation(db: Database, account_id: int, conversation_id: UUID) -> bool:
    return repo.delete_conversation(db, account_id, conversation_id)
