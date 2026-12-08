"""Answer travel questions with destination catalog data."""

import re
import unicodedata
from collections.abc import Iterable

from app.db.database import Database
from app.schemas.buddy import BuddyGuide, BuddyRequest, BuddyResponse, BuddySection
from app.schemas.destinations import DestinationResponse
from app.services.destinations import list_destinations

FOLLOW_UP = re.compile(r"^(?:and |(?:what|how) about (?:the )?)?")
OVERVIEW = re.compile(
    r"(?:tell me about|what (?:should|can) i (?:do|see)|things to do|what to do|"
    r"compare|plan (?:a|my) trip|travel guide)"
)


def _normalize(text: str) -> str:
    return " ".join(unicodedata.normalize("NFC", text).casefold().split())


def _phrases(phrases: Iterable[str]) -> re.Pattern[str]:
    alternatives = "|".join(re.escape(phrase) for phrase in sorted(phrases, key=len, reverse=True))
    # Tamil vowel signs and other combining marks are part of a word too.
    return re.compile(rf"(?<![\w\u0b80-\u0bff])(?:{alternatives})(?![\w\u0b80-\u0bff])")


TOPICS = (
    (
        "best_time_to_visit",
        "Best time to visit",
        _phrases(
            (
                "best time to visit",
                "best time",
                "best season",
                "season",
                "when should i visit",
                "when should i go",
                "when to go",
                "when to visit",
                "எப்போது",
            )
        ),
    ),
    (
        "top_attractions",
        "Top attractions",
        _phrases(
            (
                "attractions",
                "places to visit",
                "sights",
                "sightseeing",
                "what to see",
            )
        ),
    ),
    ("local_food", "Local food", _phrases(("food", "eat", "cuisine", "dishes", "உணவு"))),
    (
        "temples_and_heritage",
        "Temples and heritage",
        _phrases(
            (
                "temples and heritage",
                "temple",
                "temples",
                "heritage",
                "architecture",
                "கோவில்",
            )
        ),
    ),
    ("shopping", "Shopping", _phrases(("shopping", "shop", "markets", "souvenirs"))),
    ("festivals", "Festivals", _phrases(("festival", "festivals", "விழா"))),
    (
        "local_experiences",
        "Local experiences",
        _phrases(("experience", "experiences", "activities")),
    ),
    ("practical_travel_tips", "Practical travel tips", _phrases(("travel tips", "tips", "advice"))),
)


def _match_places(
    question: str, catalog: list[DestinationResponse]
) -> tuple[list[DestinationResponse], str]:
    names: dict[str, list[DestinationResponse]] = {}
    for place in catalog:
        for name in {
            _normalize(value)
            for value in (place.slug, place.name_en, place.name_ta, *place.aliases)
        }:
            names.setdefault(name, []).append(place)

    if not names:
        return [], question

    pattern = _phrases(names)
    matched = {
        place.slug: place
        for mention in pattern.finditer(question)
        for place in names[mention.group()]
    }
    return list(matched.values()), " ".join(pattern.sub(" ", question).split())


def answer_question(db: Database, request: BuddyRequest) -> BuddyResponse:
    catalog = list_destinations(db)
    question = _normalize(request.message)
    places, topic_text = _match_places(question, catalog)
    topics = [(key, title) for key, title, pattern in TOPICS if pattern.search(topic_text)]

    # Only reuse context for short topic-only follow-ups. An unknown new place must not
    # inherit the previous destination.
    if not places and request.previous_destination_slug:
        follow_up = FOLLOW_UP.sub("", question, count=1).rstrip("?!.,").strip()
        if any(pattern.fullmatch(follow_up) for _, _, pattern in TOPICS):
            places = [place for place in catalog if place.slug == request.previous_destination_slug]

    if not places:
        return BuddyResponse(
            message="Which destination are you planning to visit? Try asking about a place in "
            "the TripPilot catalog, like “What should I do in Trichy?”",
            guides=[],
        )

    overview = not topics and (
        not topic_text.strip("?!., ") or OVERVIEW.search(topic_text) is not None
    )
    if topics or overview:
        message = "Here’s what I found in the TripPilot guides."
    else:
        message = (
            "The catalog doesn’t have an answer to that question. I can help with attractions, "
            "local food, heritage, shopping, festivals, experiences, visiting seasons, and tips."
        )

    guides = []
    for place in places:
        highlights = place.highlights.model_dump()
        sections = (
            [
                BuddySection(title="Overview", items=[place.description]),
                BuddySection(title="Top attractions", items=highlights["top_attractions"][:3]),
            ]
            if overview
            else [
                BuddySection(
                    title=title,
                    items=[place.best_time_to_visit]
                    if key == "best_time_to_visit"
                    else highlights[key][:3],
                )
                for key, title in topics
            ]
        )
        guides.append(BuddyGuide(slug=place.slug, name=place.name_en, sections=sections))

    return BuddyResponse(message=message, guides=guides)
