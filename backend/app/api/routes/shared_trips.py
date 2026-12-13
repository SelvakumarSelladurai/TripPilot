from fastapi import APIRouter, HTTPException

from app.api.account_access import AccountRoute
from app.api.deps import DatabaseDep
from app.schemas.trips import ResolveTripShare, SharedItinerary
from app.services.trips import get_shared_trip


class SharedTripRoute(AccountRoute):
    invalid_input_detail = "Invalid shared trip link"
    unavailable_detail = "Shared itineraries unavailable"


router = APIRouter(prefix="/shared-trips", tags=["shared trips"], route_class=SharedTripRoute)


@router.post(
    "/resolve",
    summary="Read the itinerary for an active share link",
    response_model_exclude_none=True,
)
def resolve_shared_trip(request: ResolveTripShare, db: DatabaseDep) -> SharedItinerary:
    trip = get_shared_trip(db, request.token)
    if trip is None:
        raise HTTPException(404, "Shared trip unavailable")
    return trip
