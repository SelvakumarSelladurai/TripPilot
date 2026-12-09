"""Password verification and opaque account sessions."""

from hashlib import sha256
from secrets import token_urlsafe
from threading import BoundedSemaphore

from pwdlib import PasswordHash

from app.db.database import Database
from app.repositories import auth
from app.schemas.auth import Credentials

PASSWORD_HASH = PasswordHash.recommended()
DUMMY_HASH = PASSWORD_HASH.hash(token_urlsafe(32))
# Bound Argon2 memory use when requests arrive concurrently.
PASSWORD_WORKERS = BoundedSemaphore(2)


def _digest(token: str | None) -> bytes | None:
    if token is None or len(token) != 43 or not token.isascii():
        return None
    return sha256(token.encode("ascii")).digest()


def register_account(db: Database, credentials: Credentials) -> bool:
    db.prepare_catalog()
    with PASSWORD_WORKERS:
        password_hash = PASSWORD_HASH.hash(credentials.password.get_secret_value())
    return auth.create_account(db, credentials.username, password_hash)


def sign_in(
    db: Database, credentials: Credentials, previous_token: str | None, lifetime: int
) -> str | None:
    db.prepare_catalog()
    record = auth.find_credentials(db, credentials.username)
    with PASSWORD_WORKERS:
        valid = PASSWORD_HASH.verify(
            credentials.password.get_secret_value(), record[1] if record else DUMMY_HASH
        )
    if record is None or not valid:
        return None
    token = token_urlsafe(32)
    auth.create_session(
        db, record[0], sha256(token.encode("ascii")).digest(), lifetime, _digest(previous_token)
    )
    return token


def session_account(db: Database, token: str | None) -> auth.SessionAccount | None:
    digest = _digest(token)
    if digest is None:
        return None
    db.prepare_catalog()
    return auth.find_session_account(db, digest)


def sign_out(db: Database, token: str | None) -> None:
    digest = _digest(token)
    if digest is not None:
        db.prepare_catalog()
        auth.revoke_session(db, digest)
