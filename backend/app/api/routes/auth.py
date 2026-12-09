"""Registration and cookie-backed sign-in routes."""

from fastapi import APIRouter, Depends, HTTPException, Response

from app.api.account_access import (
    COOKIE_NAME,
    AccountRoute,
    CurrentAccountDep,
    SessionCookie,
    require_auth_header,
)
from app.api.deps import DatabaseDep, SettingsDep
from app.schemas.auth import Account, Credentials, Registration
from app.services import auth

router = APIRouter(prefix="/auth", tags=["accounts"], route_class=AccountRoute)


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
def me(account: CurrentAccountDep) -> Account:
    return Account(username=account.username)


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
