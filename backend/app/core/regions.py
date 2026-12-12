"""Regions supported by the Indian destination catalog."""

from pathlib import Path

from pydantic import TypeAdapter

from app.schemas.destinations import DestinationRegion

DEFAULT_STATE = "tamil-nadu"
ALL_STATES = "all"
REGIONS_PATH = Path(__file__).parents[1] / "data" / "destination-regions.json"
REGIONS = TypeAdapter(tuple[DestinationRegion, ...]).validate_json(REGIONS_PATH.read_bytes())
STATE_SLUGS = frozenset(region.slug for region in REGIONS)


def validate_state(state: str) -> str:
    if state not in STATE_SLUGS:
        raise ValueError("Unknown state or union territory")
    return state


def validate_state_filter(state: str) -> str:
    if state == ALL_STATES:
        return ALL_STATES
    return validate_state(state)
