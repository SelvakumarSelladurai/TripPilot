"""Shared session, request header, and response handling for account routes."""

from collections.abc import Awaitable, Callable
from typing import Annotated

from fastapi import Cookie, Depends, Header, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from psycopg import OperationalError

from app.api.deps import DatabaseDep
from app.repositories.auth import SessionAccount
from app.services import auth

COOKIE_NAME = "trippilot_session"
SessionCookie = Annotated[str | None, Cookie(alias=COOKIE_NAME)]


class AccountRoute(APIRoute):
    invalid_input_detail = "Invalid account input"
    unavailable_detail = "Account service unavailable"

    def get_route_handler(self) -> Callable[[Request], Awaitable[Response]]:
        handler = super().get_route_handler()

        async def handle(request: Request) -> Response:
            try:
                response = await handler(request)
            except RequestValidationError:
                return JSONResponse(
                    {"detail": self.invalid_input_detail},
                    status_code=422,
                    headers={"Cache-Control": "no-store"},
                )
            except OperationalError:
                raise HTTPException(
                    503, self.unavailable_detail, headers={"Cache-Control": "no-store"}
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


def require_account(db: DatabaseDep, session: SessionCookie = None) -> SessionAccount:
    account = auth.session_account(db, session)
    if account is None:
        raise HTTPException(401, "Sign in to access your account")
    return account


CurrentAccountDep = Annotated[SessionAccount, Depends(require_account)]
