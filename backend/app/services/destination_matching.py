"""Match normalized English names, Tamil names, slugs and catalog aliases."""

import re
import unicodedata
from collections.abc import Iterable

from app.schemas.destinations import DestinationResponse


def normalize(text: str) -> str:
    return " ".join(unicodedata.normalize("NFC", text).casefold().split())


def phrases(terms: Iterable[str]) -> re.Pattern[str]:
    alternatives = "|".join(re.escape(term) for term in sorted(terms, key=len, reverse=True))
    # Tamil vowel signs and other combining marks are part of a word too.
    return re.compile(rf"(?<![\w\u0b80-\u0bff])(?:{alternatives})(?![\w\u0b80-\u0bff])")


def match_places(
    question: str, catalog: list[DestinationResponse]
) -> tuple[list[DestinationResponse], str]:
    names: dict[str, list[DestinationResponse]] = {}
    for place in catalog:
        for name in {
            normalize(value)
            for value in (place.slug, place.name_en, place.name_ta, *place.aliases)
            if value is not None
        }:
            names.setdefault(name, []).append(place)

    if not names:
        return [], question

    pattern = phrases(names)
    matched = {
        place.slug: place
        for mention in pattern.finditer(question)
        for place in names[mention.group()]
    }
    return list(matched.values()), " ".join(pattern.sub(" ", question).split())
