import pytest
from fastapi.testclient import TestClient
from psycopg import OperationalError

from app.db.seed import load_catalog
from app.services import buddy
from tests.conftest import FakeDatabase


@pytest.fixture
def catalog(monkeypatch: pytest.MonkeyPatch):
    destinations = load_catalog()
    monkeypatch.setattr(buddy, "list_destinations", lambda db: destinations)
    return {place.slug: place for place in destinations}


@pytest.mark.parametrize(
    ("name", "slug"),
    [
        ("tRiChY", "tiruchirappalli"),
        ("Kovai", "coimbatore"),
        ("MADRAS", "chennai"),
        ("Cape\t  Comorin", "kanyakumari"),
        ("திருச்சிராப்பள்ளி", "tiruchirappalli"),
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
        ("Food in Mysuru?", False),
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
