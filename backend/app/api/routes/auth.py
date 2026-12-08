"""Registration and cookie-backed sign-in routes."""

from collections.abc import Awaitable, Callable
from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, Header, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from psycopg import OperationalError

from app.api.deps import DatabaseDep, SettingsDep
from app.schemas.auth import Account, Credentials, Registration
from app.services import auth

COOKIE_NAME = "trippilot_session"


class AuthRoute(APIRoute):
    def get_route_handler(self) -> Callable[[Request], Awaitable[Response]]:
        handler = super().get_route_handler()

        async def handle(request: Request) -> Response:
            try:
                response = await handler(request)
            except RequestValidationError:
                return JSONResponse(
                    {"detail": "Invalid account input"},
                    status_code=422,
                    headers={"Cache-Control": "no-store"},
                )
            except OperationalError:
                raise HTTPException(
                    503, "Account service unavailable", headers={"Cache-Control": "no-store"}
                ) from None
            except HTTPException as exc:
                exc.headers = {**(exc.headers or {}), "Cache-Control": "no-store"}
                raise
            response.headers["Cache-Control"] = "no-store"
            return response

        return handle


def require_auth_header(x_trippilot_auth: Annotated[str | None, Header()] = None) -> None:
    # Cross-origin HTML forms cannot send this header. Cross-origin fetch requires CORS approval.
    if x_trippilot_auth != "1":
        raise HTTPException(403, "Missing account request header")


router = APIRouter(prefix="/auth", tags=["accounts"], route_class=AuthRoute)
SessionCookie = Annotated[str | None, Cookie(alias=COOKIE_NAME)]


@router.post("/register", status_code=201, dependencies=[Depends(require_auth_header)])
def register(credentials: Registration, db: DatabaseDep) -> Account:
    if not auth.register_account(db, credentials):
        raise HTTPException(409, "This username is already in use")
    return Account(username=credentials.username)


@router.post("/login", dependencies=[Depends(require_auth_header)])
def login(
    credentials: Credentials,
    response: Response,
    db: DatabaseDep,
    settings: SettingsDep,
    session: SessionCookie = None,
) -> Account:
    token = auth.sign_in(db, credentials, session, settings.auth_session_seconds)
    if token is None:
        raise HTTPException(401, "Invalid username or password")
    response.set_cookie(
        COOKIE_NAME,
        token,
        max_age=settings.auth_session_seconds,
        httponly=True,
        samesite="strict",
        secure=settings.secure_session_cookie,
        path=settings.api_prefix,
    )
    return Account(username=credentials.username)


@router.get("/me")
def me(db: DatabaseDep, session: SessionCookie = None) -> Account:
    username = auth.session_account(db, session)
    if username is None:
        raise HTTPException(401, "Sign in to access your account")
    return Account(username=username)


@router.post("/logout", status_code=204, dependencies=[Depends(require_auth_header)])
def logout(db: DatabaseDep, settings: SettingsDep, session: SessionCookie = None) -> Response:
    auth.sign_out(db, session)
    response = Response(status_code=204)
    response.delete_cookie(
        COOKIE_NAME,
        path=settings.api_prefix,
        httponly=True,
        samesite="strict",
        secure=settings.secure_session_cookie,
    )
    return response
