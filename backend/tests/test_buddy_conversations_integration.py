import json
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.core.config import Settings
from app.main import create_app

pytestmark = pytest.mark.integration
HEADERS = {"X-TripPilot-Auth": "1"}
CONVERSATIONS = "/api/buddy/conversations"


def sign_in(client: TestClient, username: str, *, register: bool = True) -> None:
    credentials = {"username": username, "password": "long test-only passphrase"}
    if register:
        assert (
            client.post("/api/auth/register", json=credentials, headers=HEADERS).status_code == 201
        )
    assert client.post("/api/auth/login", json=credentials, headers=HEADERS).status_code == 200


def test_persists_conversations_context_and_prevents_cross_account_access(
    catalog_client: TestClient, catalog_settings: Settings, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level("DEBUG")
    assert catalog_client.get(CONVERSATIONS).status_code == 401
    assert catalog_client.post(CONVERSATIONS, json={"message": "Trichy"}).status_code == 403
    assert (
        catalog_client.post(CONVERSATIONS, json={"message": "Trichy"}, headers=HEADERS).status_code
        == 401
    )
    # Guest stateless chat remains available without authentication.
    assert catalog_client.post("/api/buddy/chat", json={"message": "Trichy"}).status_code == 200

    sign_in(catalog_client, "buddy_owner")
    try:
        conv_id = str(uuid4())
        turn1_id = str(uuid4())
        assert (
            catalog_client.post(
                CONVERSATIONS,
                json={"id": conv_id, "turn_id": turn1_id, "message": "What should I do in Trichy?"},
            ).status_code
            == 403
        )

        created = catalog_client.post(
            CONVERSATIONS,
            json={
                "id": conv_id,
                "turn_id": turn1_id,
                "message": "  What   should I do in Trichy?  ",
            },
            headers=HEADERS,
        )
        assert created.status_code == 201
        assert created.headers["cache-control"] == "no-store"
        payload1 = created.json()
        assert payload1["conversation"]["id"] == conv_id
        assert payload1["conversation"]["title"] == "What should I do in Trichy?"
        assert payload1["conversation"]["turn_count"] == 1
        assert payload1["turn"]["position"] == 1
        assert payload1["turn"]["answer"]["guides"][0]["slug"] == "tiruchirappalli"
        assert "Local food" in payload1["turn"]["answer"]["suggested_topics"]

        # Retrying the first turn with the same IDs must not duplicate conversation or turn.
        retried1 = catalog_client.post(
            CONVERSATIONS,
            json={"id": conv_id, "turn_id": turn1_id, "message": "What should I do in Trichy?"},
            headers=HEADERS,
        )
        assert retried1.status_code == 200
        assert retried1.json()["conversation"]["turn_count"] == 1
        assert retried1.json()["turn"]["id"] == turn1_id

        # Social turn preserves previous context, then follow-up uses Trichy.
        turn2_id = str(uuid4())
        social = catalog_client.post(
            f"{CONVERSATIONS}/{conv_id}/turns",
            json={
                "turn_id": turn2_id,
                "message": "Thanks!",
                "previous_destination_slug": "tiruchirappalli",
            },
            headers=HEADERS,
        )
        assert social.status_code == 200
        assert social.json()["turn"]["answer"]["preserve_destination_context"] is True
        assert social.json()["conversation"]["turn_count"] == 2

        turn3_id = str(uuid4())
        follow_up = catalog_client.post(
            f"{CONVERSATIONS}/{conv_id}/turns",
            json={
                "turn_id": turn3_id,
                "message": "What about food?",
                "previous_destination_slug": "tiruchirappalli",
            },
            headers=HEADERS,
        )
        assert follow_up.status_code == 200
        assert follow_up.json()["conversation"]["turn_count"] == 3
        guide = follow_up.json()["turn"]["answer"]["guides"][0]
        assert guide["slug"] == "tiruchirappalli"
        assert guide["sections"][0]["title"] == "Local food"

        # Rename conversation.
        renamed = catalog_client.patch(
            f"{CONVERSATIONS}/{conv_id}",
            json={"title": "  Trichy food notes  "},
            headers=HEADERS,
        )
        assert renamed.status_code == 200
        assert renamed.json()["title"] == "Trichy food notes"
        assert renamed.json()["turn_count"] == 3

        listed = catalog_client.get(CONVERSATIONS)
        assert listed.status_code == 200
        assert listed.headers["cache-control"] == "no-store"
        assert len(listed.json()) == 1
        assert listed.json()[0]["title"] == "Trichy food notes"

        detail = catalog_client.get(f"{CONVERSATIONS}/{conv_id}")
        assert detail.status_code == 200
        assert [turn["position"] for turn in detail.json()["turns"]] == [1, 2, 3]
        assert detail.json()["turns"][0]["answer"]["guides"][0]["slug"] == "tiruchirappalli"
        assert (
            detail.json()["turns"][2]["answer"]["guides"][0]["sections"][0]["title"] == "Local food"
        )

        # Session expiry / sign-out cuts off access immediately.
        assert catalog_client.post("/api/auth/logout", headers=HEADERS).status_code == 204
        assert catalog_client.get(CONVERSATIONS).status_code == 401
        assert catalog_client.get(f"{CONVERSATIONS}/{conv_id}").status_code == 401

        # Another account cannot view, resume, append, rename, delete, or claim the UUID.
        with TestClient(create_app(catalog_settings)) as other:
            sign_in(other, "buddy_other")
            assert other.get(CONVERSATIONS).json() == []
            assert other.get(f"{CONVERSATIONS}/{conv_id}").status_code == 404
            assert (
                other.post(
                    CONVERSATIONS,
                    json={"id": conv_id, "message": "Hijack attempt"},
                    headers=HEADERS,
                ).status_code
                == 404
            )
            assert (
                other.post(
                    f"{CONVERSATIONS}/{conv_id}/turns",
                    json={"message": "What about food?"},
                    headers=HEADERS,
                ).status_code
                == 404
            )
            assert (
                other.patch(
                    f"{CONVERSATIONS}/{conv_id}",
                    json={"title": "Hijacked"},
                    headers=HEADERS,
                ).status_code
                == 404
            )
            assert other.delete(f"{CONVERSATIONS}/{conv_id}", headers=HEADERS).status_code == 404

        # Owner signs back in, verifies data is intact, then deletes.
        sign_in(catalog_client, "buddy_owner", register=False)
        resumed = catalog_client.get(f"{CONVERSATIONS}/{conv_id}").json()
        assert resumed["title"] == "Trichy food notes"
        assert catalog_client.delete(f"{CONVERSATIONS}/{conv_id}").status_code == 403
        assert (
            catalog_client.delete(f"{CONVERSATIONS}/{conv_id}", headers=HEADERS).status_code == 204
        )
        assert catalog_client.get(f"{CONVERSATIONS}/{conv_id}").status_code == 404
        assert (
            catalog_client.post(
                f"{CONVERSATIONS}/{conv_id}/turns",
                json={"message": "What about food?"},
                headers=HEADERS,
            ).status_code
            == 404
        )
        with catalog_client.app.state.db.connection() as conn:
            assert conn.execute(
                "SELECT count(*) FROM buddy_turns WHERE conversation_id = %s", (conv_id,)
            ).fetchone() == (0,)

        assert "What should I do in Trichy?" not in caplog.text
        assert "Trichy food notes" not in caplog.text
    finally:
        catalog_client.cookies.clear()


def test_retries_and_validation_never_duplicate_turns(
    catalog_client: TestClient, catalog_settings: Settings, gemini
) -> None:
    # Enable mocked Gemini in a dedicated app sharing the catalog DB schema.
    gemini_settings = catalog_settings.model_copy(
        update={
            "buddy_gemini_enabled": True,
            "gemini_api_key": SecretStr("test-gemini-key"),
            "buddy_gemini_model": "test-gemini-model",
        }
    )
    requests = gemini(
        text=json.dumps(
            {
                "status": "answered",
                "message": "Visit Rockfort Temple and Sri Ranganathaswamy Temple.",
                "source_ids": [1, 2],
            }
        )
    )
    with TestClient(create_app(gemini_settings)) as client:
        sign_in(client, "buddy_retry")
        try:
            conv_id = str(uuid4())
            turn_id = str(uuid4())
            first = client.post(
                CONVERSATIONS,
                json={"id": conv_id, "turn_id": turn_id, "message": "Tell me about Trichy"},
                headers=HEADERS,
            )
            assert first.status_code == 201
            assert len(requests) == 1

            # Concurrent retries of turn 2 with the same turn_id hit DB/service once cleanly.
            turn2_id = str(uuid4())

            def send_turn(_: int) -> tuple[int, int]:
                res = client.post(
                    f"{CONVERSATIONS}/{conv_id}/turns",
                    json={
                        "turn_id": turn2_id,
                        "message": "What about local food?",
                        "previous_destination_slug": "tiruchirappalli",
                    },
                    headers=HEADERS,
                )
                return res.status_code, res.json()["conversation"]["turn_count"]

            with ThreadPoolExecutor(max_workers=2) as executor:
                results = list(executor.map(send_turn, range(2)))
            assert all(code == 200 for code, _ in results)
            assert client.get(f"{CONVERSATIONS}/{conv_id}").json()["turns"]
            assert len(client.get(f"{CONVERSATIONS}/{conv_id}").json()["turns"]) == 2

            # Validation rejects blank/NUL/overlong titles and extra fields.
            for invalid in ({"title": "   "}, {"title": "Bad\x00Title"}, {"title": "a" * 81}, {}):
                assert (
                    client.patch(
                        f"{CONVERSATIONS}/{conv_id}", json=invalid, headers=HEADERS
                    ).status_code
                    == 422
                )
            assert (
                client.post(
                    f"{CONVERSATIONS}/{conv_id}/turns",
                    json={"message": "   "},
                    headers=HEADERS,
                ).status_code
                == 422
            )
            # Expired DB session returns 401 even if cookie is still sent.
            with client.app.state.db.connection() as conn:
                conn.execute("UPDATE account_sessions SET expires_at = now() - interval '1 minute'")
            assert client.get(CONVERSATIONS).status_code == 401
        finally:
            client.cookies.clear()
