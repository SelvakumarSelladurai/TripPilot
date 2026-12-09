import json

import pytest
from fastapi.testclient import TestClient

from app.api.account_access import require_account
from app.db.seed import load_catalog
from app.repositories.auth import SessionAccount
from app.services import buddy, trip_drafts

HEADERS = {"X-TripPilot-Auth": "1"}
PATH = "/api/trips/draft"


@pytest.fixture
def draft_client(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    catalog = load_catalog()
    monkeypatch.setitem(
        client.app.dependency_overrides,
        require_account,
        lambda: SessionAccount(7, "private_account_123"),
    )
    monkeypatch.setattr(
        trip_drafts,
        "list_destinations",
        lambda _, *, state: [place for place in catalog if not state or place.state == state],
    )
    return client


def test_buddy_offers_an_editable_draft_without_accessing_the_account(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    def unexpected(*args, **kwargs):
        pytest.fail("Draft handoff should not query catalog or private bookmarks")

    monkeypatch.setattr(buddy, "list_destinations", unexpected)
    response = client.post(
        "/api/buddy/chat", json={"message": "Plan a 3-day Kerala trip using my saved places"}
    )
    assert response.status_code == 200
    assert response.json()["offer_trip_draft"] is True
    assert response.json()["preserve_destination_context"] is True
    assert response.json()["guides"] == []
    assert client.post(PATH, json={}, headers=HEADERS).status_code == 401


@pytest.mark.parametrize(
    ("prompt", "days", "first_slug"),
    [
        ("A two-day trip around Kovai", 2, "coimbatore"),
        ("Trip to திருச்சிராப்பள்ளி for 1 day", 1, "tiruchirappalli"),
    ],
)
def test_draft_resolves_catalog_aliases_and_tamil(
    draft_client: TestClient, prompt: str, days: int, first_slug: str
) -> None:
    response = draft_client.post(PATH, json={"prompt": prompt}, headers=HEADERS)
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    draft = response.json()
    assert draft["source"] == "catalog"
    assert len(draft["days"]) == days
    assert draft["days"][0][0]["slug"] == first_slug


def test_gemini_receives_catalog_candidates_and_returns_grounded_stops(
    draft_client: TestClient, gemini, caplog
) -> None:
    requests = gemini(text=json.dumps({"days": [["munnar"], ["alappuzha"], ["kochi"]]}))
    caplog.set_level("DEBUG")
    response = draft_client.post(
        PATH, json={"prompt": "Plan a 3-day Kerala trip. Private preference."}, headers=HEADERS
    )
    assert response.status_code == 200
    draft = response.json()
    assert draft["source"] == "gemini"
    assert [stops[0]["slug"] for stops in draft["days"]] == ["munnar", "alappuzha", "kochi"]
    payload = json.loads(requests[0].content)
    prompt = json.loads(payload["contents"][0]["parts"][0]["text"])
    assert {place["slug"] for place in prompt["candidates"]} == {"munnar", "alappuzha", "kochi"}
    assert "private_account_123" not in requests[0].content.decode()
    assert payload["generationConfig"]["responseMimeType"] == "application/json"
    assert "days" in payload["generationConfig"]["responseJsonSchema"]["properties"]
    assert "Private preference" not in caplog.text
    assert "test-gemini-key" not in caplog.text


@pytest.mark.parametrize(
    "provider",
    [
        {"text": '{"days":[["ooty"],["munnar"],["kochi"]]}'},
        {"text": '{"days":[["munnar"],["munnar"],[]]}'},
        {"text": '{"days":[["munnar"]]}'},
        {"text": '{"days":[[],[],[]]}'},
        {"text": "not valid JSON"},
        {"status": 429},
        {"status": 503},
        {"delay": 0.5},
    ],
)
def test_bad_provider_results_fall_back_to_catalog(
    draft_client: TestClient, gemini, settings, provider
) -> None:
    settings.buddy_gemini_timeout_seconds = 0.1 if "delay" in provider else 8
    requests = gemini(**provider)
    response = draft_client.post(PATH, json={"state": "kerala", "day_count": 3}, headers=HEADERS)
    assert response.status_code == 200
    draft = response.json()
    assert draft["source"] == "catalog"
    assert {day[0]["slug"] for day in draft["days"]} == {"munnar", "alappuzha", "kochi"}
    assert len(requests) == 1


@pytest.mark.parametrize(
    "prompt", ["I'd like a 2-day trip", "3 days in Kerala and Goa", "12 days in Goa"]
)
def test_ambiguous_or_unsupported_input_skips_provider(
    draft_client: TestClient, gemini, prompt: str
) -> None:
    requests = gemini(text='{"days":[["munnar"]]}')
    response = draft_client.post(PATH, json={"prompt": prompt}, headers=HEADERS)
    assert response.status_code == 200
    assert response.json()["status"] == "needs_input"
    assert not requests
