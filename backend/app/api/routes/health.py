from fastapi import APIRouter, Response, status

from app.api.deps import DatabaseDep, SettingsDep
from app.schemas.health import HealthResponse, LivenessResponse
from app.services.health import build_health_report

router = APIRouter(prefix="/health", tags=["health"])


@router.get(
    "",
    response_model=HealthResponse,
    summary="Service and database health",
    responses={503: {"model": HealthResponse, "description": "Database unreachable"}},
)
def health(settings: SettingsDep, db: DatabaseDep, response: Response) -> HealthResponse:
    report = build_health_report(settings, db)
    if report.status != "ok":
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return report


@router.get("/live", response_model=LivenessResponse, summary="Process liveness (no dependencies)")
def liveness() -> LivenessResponse:
    return LivenessResponse(status="ok")
