"""Answer travel questions with destination catalog data."""

import json
import logging
import re
from itertools import zip_longest

from starlette.concurrency import run_in_threadpool

from app.core.config import Settings
from app.core.regions import REGIONS
from app.db.database import Database
from app.schemas.buddy import (
    BUDDY_CONTEXT_LIMIT,
    BuddyGuide,
    BuddyRequest,
    BuddyResponse,
    BuddySection,
)
from app.schemas.destinations import DestinationResponse
from app.services.buddy_gemini import synthesize
from app.services.destination_matching import match_places
from app.services.destination_matching import normalize as _normalize
from app.services.destination_matching import phrases as _phrases
from app.services.destinations import list_destinations
from app.services.trip_drafts import requests_draft

logger = logging.getLogger(__name__)

FOLLOW_UP = re.compile(r"^(?:and\s+)?(?:(?:what|how) about\s+(?:the\s+)?)?")
OVERVIEW = re.compile(
    r"(?:tell me about|what (?:should|can) i (?:do|see)|things to do|what to do|"
    r"what is there to (?:do|see)|compare|plan (?:a|my) trip|travel guide|itinerary)"
)
CATALOG_GAP = (
    "The catalog doesn’t have an answer to that question. I can help with attractions, "
    "local food, heritage, shopping, festivals, experiences, visiting seasons, and tips."
)

GREETING = r"(?:h+i+|hello|hey|good (?:morning|afternoon|evening))"
SOCIAL_REPLIES = (
    (
        r"வணக்கம்",
        "வணக்கம்! நான் TripPilot பயணத் தோழன். இந்தியாவில் எந்த இடத்தைப் பற்றி பேசலாம்?",
    ),
    (
        rf"(?:{GREETING} )?(?:how are you(?: doing)?|how are things|whats up|hows it going)",
        "I’m doing well and ready to chat! How are you doing?",
    ),
    (
        r"(?:im |i am )?(?:good|great|fine|doing well)(?: thanks)?",
        "Glad to hear it! What’s on your mind?",
    ),
    (
        r"(?:lets chat|can we (?:talk|chat)|i (?:just )?want to (?:talk|chat))",
        "Of course. How’s your day going?",
    ),
    (
        rf"(?:{GREETING} )?(?:who are you|whats your name|what can you (?:do|help me with))",
        "I’m TripPilot’s Travel Buddy. We can chat or talk through travel ideas, food, places "
        "to visit, and when to go across India.",
    ),
    (
        rf"(?:{GREETING} )?(?:tell me a joke|make me laugh)",
        "Why did the traveler bring a pencil? In case they needed to draw a map.",
    ),
    (r"(?:thanks|thank you|thx)(?: so much| very much)?(?: buddy)?", "You’re welcome!"),
    (r"(?:bye|goodbye|see you|talk to you later)(?: buddy)?", "See you later. Happy travels!"),
    (
        rf"{GREETING}(?: there| buddy| travel buddy)?",
        "Hi! I’m TripPilot’s Travel Buddy. How’s your day going?",
    ),
)

GENERAL_TRIP_QUESTION = re.compile(
    r"(?:(?:can you )?help me plan (?:a|my) (?:trip|vacation)|"
    r"i (?:need|want) (?:some )?(?:travel ideas|trip ideas)|"
    r"where should i (?:go|travel|visit)|where can i go|what can i visit|"
    r"what are (?:some |the best )?places to visit|(?:can you )?recommend (?:places|destinations))"
)
REGIONAL_DISCOVERY = re.compile(
    rf"(?:{GENERAL_TRIP_QUESTION.pattern} (?:in|to|around) )?(?P<region>.+)"
)


def _conversational_text(text: str) -> str:
    text = re.sub(r"[’']", "", _normalize(text))
    return " ".join(re.sub(r"[^\w\s\u0b80-\u0bff]", " ", text).split())


REGION_BY_NAME = {_conversational_text(region.name): region for region in REGIONS}


LIVE_DETAILS = _phrases(
    (
        "weather",
        "forecast",
        "ticket prices",
        "ticket price",
        "ticket cost",
        "ticket costs",
        "ticket fee",
        "entry fee",
        "entry fees",
        "admission",
        "opening hours",
        "opening time",
        "closing time",
        "closing hours",
        "timings",
        "open now",
        "open today",
        "open tomorrow",
        "close today",
        "வானிலை",
        "நுழைவுக் கட்டணம்",
        "திறக்கும் நேரம்",
    )
)
LIVE_DETAIL_QUESTION = re.compile(
    r"\b(?:when|what time)\b.+\b(?:open|opens|close|closes)\b|"
    r"\b(?:is|are)\b.*\bopen(?:\s+(?:on|at|during)\b|[?!.]*$)|"
    r"\bhow much\b.+\b(?:ticket|tickets|entry|enter|cost)\b"
)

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


def _topic_only_follow_up(question: str) -> bool:
    follow_up = FOLLOW_UP.sub("", question, count=1).rstrip("?!.,").strip()
    return LIVE_DETAILS.fullmatch(follow_up) is not None or any(
        follow_up == title.casefold() or pattern.fullmatch(follow_up)
        for _, title, pattern in TOPICS
    )


def _suggest_topics(answer: BuddyResponse, places: list[DestinationResponse]) -> list[str]:
    if not 1 <= len(places) <= BUDDY_CONTEXT_LIMIT:
        return []
    displayed = {section.title for guide in answer.guides for section in guide.sections}
    available = [
        {key for key, items in place.highlights.model_dump().items() if items}
        | ({"best_time_to_visit"} if place.best_time_to_visit else set())
        for place in places
    ]
    return [
        title
        for key, title, _ in TOPICS
        if title not in displayed and all(key in keys for keys in available)
    ][:4]


def _retrieve_guides(request: BuddyRequest, catalog: list[DestinationResponse]) -> BuddyResponse:
    question = _normalize(request.message)
    places, topic_text = match_places(question, catalog)
    topics = [(key, title) for key, title, pattern in TOPICS if pattern.search(topic_text)]
    region = None

    if not places:
        discovery = REGIONAL_DISCOVERY.fullmatch(_conversational_text(question))
        region = REGION_BY_NAME.get(discovery["region"]) if discovery else None
        if region:
            places = [place for place in catalog if place.state == region.slug][:3]

    # Only reuse context for short topic-only follow-ups. An unknown new place must not
    # inherit the previous destination.
    if not places and _topic_only_follow_up(question):
        previous_slugs = request.previous_destination_slugs
        if not previous_slugs and request.previous_destination_slug:
            previous_slugs = [request.previous_destination_slug]
        catalog_by_slug = {place.slug: place for place in catalog}
        if all(slug in catalog_by_slug for slug in previous_slugs):
            places = [catalog_by_slug[slug] for slug in dict.fromkeys(previous_slugs)]

    if not places:
        if GENERAL_TRIP_QUESTION.fullmatch(_conversational_text(topic_text)):
            return BuddyResponse(
                message="Which state or union territory would you like to explore? Try “Kerala” "
                "or name a destination if you already have one in mind.",
                guides=[],
            )
        return BuddyResponse(
            message="Which destination are you planning to visit? Try asking about a place in "
            "the TripPilot catalog, like “What should I do in Trichy?”",
            guides=[],
        )

    if LIVE_DETAILS.search(topic_text) or LIVE_DETAIL_QUESTION.search(topic_text):
        return BuddyResponse(
            message="The TripPilot guides don’t verify live weather, ticket prices, or opening "
            "hours. Check a current forecast or the attraction’s official information.",
            guides=[
                BuddyGuide(slug=place.slug, name=place.name_en, sections=[]) for place in places
            ],
        )

    overview = (
        region is not None
        or not topics
        and (not topic_text.strip("?!., ") or OVERVIEW.search(topic_text) is not None)
    )
    guides = []
    for place in places:
        highlights = place.highlights.model_dump()
        highlights["best_time_to_visit"] = (
            [place.best_time_to_visit] if place.best_time_to_visit else []
        )
        sections = (
            [
                BuddySection(title="Overview", items=[place.description]),
                BuddySection(title="Top attractions", items=highlights["top_attractions"][:3]),
            ]
            if overview
            else [
                BuddySection(title=title, items=highlights[key][:3])
                for key, title in topics
                if highlights[key]
            ]
        )
        guides.append(
            BuddyGuide(
                slug=place.slug, name=place.name_en, sections=[s for s in sections if s.items]
            )
        )

    if region:
        message = f"Here are a few places to explore in {region.name}."
    elif all(guide.sections for guide in guides):
        message = "Here’s what I found in the TripPilot guides."
    elif any(guide.sections for guide in guides):
        message = "The guides cover this topic for some of these destinations."
    else:
        message = CATALOG_GAP
    return BuddyResponse(message=message, guides=guides)


def _gemini_context(
    guides: list[BuddyGuide], tamil_names: dict[str, str | None], settings: Settings
) -> tuple[str, dict[int, tuple[BuddyGuide, BuddySection]]]:
    excerpts: list[str] = []
    sources: dict[int, tuple[BuddyGuide, BuddySection]] = {}
    context_chars = 2  # JSON array brackets

    # Take one section per destination per round so a comparison can cover every place.
    for sections in zip_longest(*(guide.sections for guide in guides)):
        for guide, section in zip(guides, sections, strict=True):
            if section is None:
                continue
            source_id = len(excerpts) + 1
            excerpt = json.dumps(
                {
                    "id": source_id,
                    "slug": guide.slug,
                    "name_en": guide.name,
                    "name_ta": tamil_names[guide.slug],
                    **section.model_dump(),
                },
                ensure_ascii=False,
                separators=(",", ":"),
            )
            next_size = context_chars + len(excerpt) + bool(excerpts)  # comma between excerpts
            if next_size > settings.buddy_gemini_max_context_chars:
                continue
            excerpts.append(excerpt)
            sources[source_id] = (guide, section)
            context_chars = next_size
            if len(excerpts) == settings.buddy_gemini_max_context_sections:
                return "[" + ",".join(excerpts) + "]", sources
    return "[" + ",".join(excerpts) + "]", sources


async def answer_question(db: Database, request: BuddyRequest, settings: Settings) -> BuddyResponse:
    conversational_text = _conversational_text(request.message)
    for pattern, reply in SOCIAL_REPLIES:
        if re.fullmatch(pattern, conversational_text):
            return BuddyResponse(message=reply, guides=[], preserve_destination_context=True)

    if requests_draft(request.message):
        return BuddyResponse(
            message="I can turn this into a day-by-day draft using TripPilot’s destination guides. "
            "Review the stops before saving your trip.",
            guides=[],
            preserve_destination_context=True,
            offer_trip_draft=True,
        )

    catalog = await run_in_threadpool(list_destinations, db, state=None)
    fallback = _retrieve_guides(request, catalog)
    if fallback.guides:
        catalog_by_slug = {place.slug: place for place in catalog}
        places = [catalog_by_slug[guide.slug] for guide in fallback.guides]
        fallback.suggested_topics = _suggest_topics(fallback, places)
    api_key = settings.gemini_api_key.get_secret_value().strip()
    if not settings.buddy_gemini_enabled or not api_key:
        return fallback

    expected_slugs = {guide.slug for guide in fallback.guides}
    if not expected_slugs or not all(guide.sections for guide in fallback.guides):
        return fallback
    tamil_names = {place.slug: place.name_ta for place in catalog}
    context_json, sources = _gemini_context(fallback.guides, tamil_names, settings)
    if {guide.slug for guide, _ in sources.values()} != expected_slugs:
        return fallback

    result = await synthesize(
        settings=settings,
        api_key=api_key,
        question=request.message,
        context_json=context_json,
    )
    if result is None:
        return fallback
    if result.status == "insufficient_evidence" and not result.source_ids:
        return BuddyResponse(
            message=CATALOG_GAP,
            guides=[guide.model_copy(update={"sections": []}) for guide in fallback.guides],
            suggested_topics=fallback.suggested_topics,
        )

    cited_ids = set(result.source_ids)
    if result.status != "answered" or not cited_ids or cited_ids - sources.keys():
        logger.info("Gemini returned invalid source references; using the catalog answer")
        return fallback
    cited: dict[str, list[BuddySection]] = {}
    for source_id, (guide, section) in sources.items():
        if source_id in cited_ids:
            cited.setdefault(guide.slug, []).append(section)
    if cited.keys() != expected_slugs:
        logger.info("Gemini omitted a destination reference; using the catalog answer")
        return fallback

    return BuddyResponse(
        message=result.message,
        guides=[
            guide.model_copy(update={"sections": cited[guide.slug]}) for guide in fallback.guides
        ],
        suggested_topics=fallback.suggested_topics,
    )
