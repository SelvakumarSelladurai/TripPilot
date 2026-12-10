import json

import pytest
from fastapi.testclient import TestClient
from psycopg import OperationalError
from pydantic import SecretStr

from app.core.config import Settings
from app.db.seed import load_catalog
from app.services import buddy
from tests.conftest import FakeDatabase


@pytest.fixture
def catalog(monkeypatch: pytest.MonkeyPatch):
    destinations = load_catalog()

    def list_destinations(db, *, state):
        assert state is None
        return destinations

    monkeypatch.setattr(buddy, "list_destinations", list_destinations)
    return {place.slug: place for place in destinations}


@pytest.mark.parametrize(
    ("question", "expected"),
    [
        ("hi", "Hi!"),
        ("Hello Buddy 👋", "How’s your day going?"),
        ("Hey, how are you?", "I’m doing well"),
        ("I'm good, thanks!", "Glad to hear it!"),
        ("What’s your name?", "TripPilot’s Travel Buddy"),
        ("Tell me a joke!", "draw a map"),
        ("Thanks, Buddy!", "You’re welcome!"),
        ("Goodbye", "See you later"),
        ("வணக்கம்!", "வணக்கம்!"),
    ],
)
def test_small_talk_does_not_require_catalog_or_gemini(
    client: TestClient, monkeypatch: pytest.MonkeyPatch, question: str, expected: str
) -> None:
    def unexpected(*args, **kwargs):
        pytest.fail("A social turn should not need catalog retrieval or Gemini")

    monkeypatch.setattr(buddy, "list_destinations", unexpected)
    monkeypatch.setattr(buddy, "synthesize", unexpected)
    response = client.post(
        "/api/buddy/chat", json={"message": question, "previous_destination_slug": "ooty"}
    )
    assert response.status_code == 200
    payload = response.json()
    assert expected in payload["message"]
    assert payload["guides"] == []
    assert payload["preserve_destination_context"] is True


@pytest.mark.parametrize("question", ["Where should I go?", "Can you help me plan a trip?"])
def test_general_trip_planning_asks_for_region(client: TestClient, catalog, question) -> None:
    payload = client.post("/api/buddy/chat", json={"message": question}).json()
    assert "Which state or union territory" in payload["message"]
    assert payload["guides"] == []
    assert "preserve_destination_context" not in payload


@pytest.mark.parametrize(
    ("name", "slug"),
    [
        ("tRiChY", "tiruchirappalli"),
        ("Kovai", "coimbatore"),
        ("MADRAS", "chennai"),
        ("Cape\t  Comorin", "kanyakumari"),
        ("திருச்சிராப்பள்ளி", "tiruchirappalli"),
        ("Mysuru", "mysuru"),
    ],
)
def test_uses_catalog_aliases_and_links(client: TestClient, catalog, name: str, slug: str) -> None:
    response = client.post("/api/buddy/chat", json={"message": f"What should I do in {name}?"})
    assert response.status_code == 200
    (guide,) = response.json()["guides"]
    assert guide == {
        "slug": slug,
        "name": catalog[slug].name_en,
        "sections": [
            {"title": "Overview", "items": [catalog[slug].description]},
            {"title": "Top attractions", "items": catalog[slug].highlights.top_attractions[:3]},
        ],
    }


def test_answers_multiple_topics_for_multiple_places(client: TestClient, catalog) -> None:
    response = client.post(
        "/api/buddy/chat", json={"message": "Best time to visit and food in Madras and Kovai"}
    )
    guides = response.json()["guides"]
    assert [guide["slug"] for guide in guides] == ["chennai", "coimbatore"]
    for guide in guides:
        place = catalog[guide["slug"]]
        assert guide["sections"] == [
            {"title": "Best time to visit", "items": [place.best_time_to_visit]},
            {"title": "Local food", "items": place.highlights.local_food[:3]},
        ]


@pytest.mark.parametrize(
    ("question", "matched"),
    [
        ("What about food?", True),
        ("Food in Imaginaryville?", False),
        ("Food in Ootychester?", False),
    ],
)
def test_only_carries_context_for_topic_only_questions(
    client: TestClient, catalog, question: str, matched: bool
) -> None:
    response = client.post(
        "/api/buddy/chat", json={"message": question, "previous_destination_slug": "ooty"}
    )
    payload = response.json()
    if matched:
        (guide,) = payload["guides"]
        assert guide["slug"] == "ooty"
        assert guide["sections"][0]["items"] == catalog["ooty"].highlights.local_food[:3]
    else:
        assert not payload["guides"]
    assert "preserve_destination_context" not in payload


def test_travel_question_with_greeting_still_retrieves_guide(client: TestClient, catalog) -> None:
    response = client.post("/api/buddy/chat", json={"message": "Hi! What should I do in Trichy?"})
    assert response.status_code == 200
    assert response.json()["guides"][0]["slug"] == "tiruchirappalli"


@pytest.mark.parametrize("question", ["Where should I go in Kerala?", "Kerala"])
def test_region_discovery_returns_only_guides_in_that_region(client: TestClient, catalog, question):
    response = client.post("/api/buddy/chat", json={"message": question})
    assert response.status_code == 200
    payload = response.json()
    assert "Kerala" in payload["message"]
    assert {guide["slug"] for guide in payload["guides"]} == {"alappuzha", "kochi", "munnar"}


def test_suggested_topics_work_after_a_comparison(client: TestClient, catalog, gemini) -> None:
    requests = gemini(text=_answer(1, 2))
    slugs = ["tiruchirappalli", "chennai"]
    data = {"message": "What about local food?", "previous_destination_slugs": slugs + slugs[:1]}
    response = client.post("/api/buddy/chat", json=data)
    assert response.status_code == 200
    payload = response.json()
    assert payload["message"] == "A concise catalog answer."
    assert [guide["slug"] for guide in payload["guides"]] == slugs
    assert "Local food" not in payload["suggested_topics"]
    assert "Best time to visit" in payload["suggested_topics"]
    (sent,) = requests
    body = json.loads(sent.content)
    prompt = json.loads(body["contents"][0]["parts"][0]["text"])
    assert [(source["slug"], source["title"]) for source in prompt["catalog"]] == [
        (slug, "Local food") for slug in slugs
    ]


def test_only_suggests_available_topics_and_never_applies_context_to_another_place(
    client: TestClient, catalog, gemini
) -> None:
    requests = gemini(text=_answer(1, 2))
    response = client.post(
        "/api/buddy/chat",
        json={
            "message": "Food in Mysuru?",
            "previous_destination_slugs": ["chennai", "coimbatore"],
        },
    )
    assert response.status_code == 200
    assert not requests
    payload = response.json()
    assert "doesn’t have an answer" in payload["message"]
    assert [guide["slug"] for guide in payload["guides"]] == ["mysuru"]
    assert payload["suggested_topics"] == ["Top attractions"]


@pytest.mark.parametrize("slugs", [["chennai"] * 6, ["invalid slug"]])
def test_rejects_invalid_comparison_context(client: TestClient, slugs: list[str]) -> None:
    response = client.post(
        "/api/buddy/chat", json={"message": "Food?", "previous_destination_slugs": slugs}
    )
    assert response.status_code == 422


def test_unsupported_topic_returns_guide_without_inventing_an_answer(
    client: TestClient, catalog
) -> None:
    payload = client.post(
        "/api/buddy/chat", json={"message": "Can you recommend hotels in Ooty?"}
    ).json()

    assert "doesn’t have an answer" in payload["message"]
    assert payload["guides"] == [{"name": "Ooty", "slug": "ooty", "sections": []}]


@pytest.mark.parametrize("message", ["", " \t\n", "a" * 501, "Ooty\x00", None])
def test_invalid_message_is_rejected(client: TestClient, message) -> None:
    response = client.post("/api/buddy/chat", json={"message": message})
    assert response.status_code == 422


def test_buddy_reports_catalog_unavailable(
    client: TestClient, fake_db: FakeDatabase, monkeypatch: pytest.MonkeyPatch
) -> None:
    def unavailable() -> None:
        raise OperationalError("internal error")

    monkeypatch.setattr(fake_db, "prepare_catalog", unavailable)
    response = client.post("/api/buddy/chat", json={"message": "Ooty"})
    assert response.status_code == 503
    assert response.json() == {"detail": "Destination catalog unavailable"}


def _answer(*source_ids: int) -> str:
    return json.dumps(
        {"status": "answered", "message": "A concise catalog answer.", "source_ids": source_ids}
    )


@pytest.mark.parametrize(
    ("question", "previous_slug", "slug", "section"),
    [
        ("What should I do in Trichy?", None, "tiruchirappalli", "Overview"),
        ("Food in Kovai?", None, "coimbatore", "Local food"),
        ("Food in Madras?", None, "chennai", "Local food"),
        ("மதுரை உணவு?", None, "madurai", "Local food"),
        ("What about food?", "tiruchirappalli", "tiruchirappalli", "Local food"),
    ],
)
def test_gemini_receives_only_relevant_catalog_excerpts(
    client: TestClient, catalog, gemini, question: str, previous_slug, slug: str, section: str
) -> None:
    requests = gemini(text=_answer(1))
    response = client.post(
        "/api/buddy/chat", json={"message": question, "previous_destination_slug": previous_slug}
    )

    assert response.status_code == 200
    (sent,) = requests
    assert sent.url.path.endswith("/models/test-gemini-model:generateContent")
    assert sent.headers["x-goog-api-key"] == "test-gemini-key"
    body = json.loads(sent.content)
    config = body["generationConfig"]
    assert config["responseMimeType"] == "application/json"
    assert "source_ids" in config["responseJsonSchema"]["required"]
    assert "tools" not in body
    prompt = json.loads(body["contents"][0]["parts"][0]["text"])
    assert prompt["question"] == question
    sources = prompt["catalog"]
    assert {source["slug"] for source in sources} == {slug}
    assert {source["name_ta"] for source in sources} == {catalog[slug].name_ta}
    assert [source["title"] for source in sources] == (
        ["Overview", "Top attractions"] if section == "Overview" else [section]
    )
    payload = response.json()
    assert payload.pop("suggested_topics")
    assert payload == {
        "message": "A concise catalog answer.",
        "guides": [
            {
                "slug": slug,
                "name": catalog[slug].name_en,
                "sections": [{"title": section, "items": sources[0]["items"]}],
            }
        ],
    }


def test_comparison_retrieves_each_destination_within_context_limits(
    client: TestClient, catalog, settings: Settings, gemini
) -> None:
    settings.buddy_gemini_max_context_sections = 2
    settings.buddy_gemini_max_context_chars = 450
    requests = gemini(text=_answer(2, 1))
    response = client.post("/api/buddy/chat", json={"message": "Compare Madras and Kovai"})

    (sent,) = requests
    prompt_text = json.loads(sent.content)["contents"][0]["parts"][0]["text"]
    context_json = prompt_text.split(',"catalog":', maxsplit=1)[1][:-1]
    assert len(context_json) <= settings.buddy_gemini_max_context_chars
    assert [(source["slug"], source["title"]) for source in json.loads(context_json)] == [
        ("chennai", "Overview"),
        ("coimbatore", "Overview"),
    ]
    assert [guide["slug"] for guide in response.json()["guides"]] == ["chennai", "coimbatore"]


@pytest.mark.parametrize(
    ("question", "expected"),
    [
        ("What's today's weather in Trichy during the best season?", "don’t verify live weather"),
        ("What are the ticket prices for temples in Trichy?", "don’t verify live weather"),
        ("Opening hours for temple sites in Trichy?", "don’t verify live weather"),
        ("When does Rockfort Temple in Trichy open?", "don’t verify live weather"),
        ("Hotels in Trichy?", "doesn’t have an answer"),
        ("Food in Imaginaryville?", "Which destination"),
    ],
)
def test_missing_catalog_evidence_skips_gemini(
    client: TestClient, catalog, gemini, question: str, expected: str
) -> None:
    requests = gemini(text=_answer(1))
    response = client.post(
        "/api/buddy/chat", json={"message": question, "previous_destination_slug": "ooty"}
    )
    assert not requests
    assert expected in response.json()["message"]
    assert all(not guide["sections"] for guide in response.json()["guides"])


def test_gemini_can_report_insufficient_evidence(client: TestClient, catalog, gemini) -> None:
    requests = gemini(
        text='{"status":"insufficient_evidence","message":"Unverified details","source_ids":[]}'
    )
    response = client.post(
        "/api/buddy/chat", json={"message": "Which temple in Trichy has a lift?"}
    )
    assert len(requests) == 1
    assert "doesn’t have an answer" in response.json()["message"]
    assert response.json()["guides"] == [
        {"slug": "tiruchirappalli", "name": "Tiruchirappalli", "sections": []}
    ]


@pytest.mark.parametrize(
    "provider",
    [
        {"text": "not JSON with private provider details"},
        {"text": '{"status":"answered","message":"Example","source_ids":["1"]}'},
        {"text": '{"status":"answered","message":"  ","source_ids":[1]}'},
        {"text": '{"status":"answered","message":"Text","source_ids":[1],"links":["/bad"]}'},
        {"text": _answer()},
        {"text": _answer(1)},  # The comparison omits one destination.
        {"text": _answer(1, 3)},  # Third section was outside the bounded context.
        {"text": _answer(1), "finish": "MAX_TOKENS"},
        {"status": 429},
        {"status": 503},
        {"delay": 0.5},
    ],
)
def test_gemini_failures_return_catalog_fallback(
    client: TestClient, catalog, settings: Settings, gemini, provider, caplog
) -> None:
    caplog.set_level("DEBUG")
    settings.buddy_gemini_timeout_seconds = 0.1 if "delay" in provider else 8
    requests = gemini(**provider)
    request = {"message": "Compare Trichy and Madras? Private chat text"}
    settings.buddy_gemini_enabled = False
    expected = client.post("/api/buddy/chat", json=request).json()
    settings.buddy_gemini_enabled = True
    settings.buddy_gemini_max_context_sections = 2

    response = client.post("/api/buddy/chat", json=request)
    assert response.status_code == 200
    assert response.json() == expected
    assert len(requests) == 1
    for private in ("test-gemini-key", "private provider details", "Private chat text"):
        assert private not in caplog.text


@pytest.mark.parametrize("skip_reason", ["disabled", "missing_key", "context_chars", "sections"])
def test_unavailable_synthesis_uses_full_catalog_fallback(
    client: TestClient, catalog, settings: Settings, gemini, skip_reason: str
) -> None:
    requests = gemini(text=_answer(1))
    settings.buddy_gemini_enabled = skip_reason != "disabled"
    if skip_reason == "missing_key":
        settings.gemini_api_key = SecretStr(" ")
    if skip_reason == "context_chars":
        settings.buddy_gemini_max_context_chars = 100
    if skip_reason == "sections":
        settings.buddy_gemini_max_context_sections = 1
    response = client.post("/api/buddy/chat", json={"message": "Compare Madras and Kovai"})

    assert not requests
    assert response.json()["message"] == "Here’s what I found in the TripPilot guides."
    assert [guide["slug"] for guide in response.json()["guides"]] == ["chennai", "coimbatore"]
    assert all(len(guide["sections"]) == 2 for guide in response.json()["guides"])


def test_saved_conversations_require_session_and_csrf_header(client: TestClient) -> None:
    from app.services.buddy_conversations import derive_title

    assert derive_title("  What   about Trichy?  ") == "What about Trichy?"
    assert len(derive_title("x " * 60)) <= 80
    assert derive_title("x " * 60).endswith("…")

    assert client.get("/api/buddy/conversations").status_code == 401
    assert client.post("/api/buddy/conversations", json={"message": "Trichy"}).status_code == 403
    assert (
        client.post(
            "/api/buddy/conversations",
            json={"message": "Trichy"},
            headers={"X-TripPilot-Auth": "1"},
        ).status_code
        == 401
    )
