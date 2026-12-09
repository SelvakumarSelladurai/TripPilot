"""Account and session persistence."""

from typing import NamedTuple

from app.db.database import Database


class SessionAccount(NamedTuple):
    id: int
    username: str


def create_account(db: Database, username: str, password_hash: str) -> bool:
    with db.connection() as conn:
        return (
            conn.execute(
                "INSERT INTO accounts (username, password_hash) VALUES (%s, %s) "
                "ON CONFLICT (username) DO NOTHING",
                (username, password_hash),
            ).rowcount
            == 1
        )


def find_credentials(db: Database, username: str) -> tuple[int, str] | None:
    with db.connection() as conn:
        return conn.execute(
            "SELECT id, password_hash FROM accounts WHERE username = %s", (username,)
        ).fetchone()


def create_session(
    db: Database, account_id: int, digest: bytes, lifetime: int, previous: bytes | None
) -> None:
    with db.connection() as conn:
        conn.execute("DELETE FROM account_sessions WHERE expires_at <= now()")
        if previous is not None:
            conn.execute("DELETE FROM account_sessions WHERE token_digest = %s", (previous,))
        conn.execute(
            "INSERT INTO account_sessions (token_digest, account_id, expires_at) "
            "VALUES (%s, %s, now() + make_interval(secs => %s))",
            (digest, account_id, lifetime),
        )


def find_session_account(db: Database, digest: bytes) -> SessionAccount | None:
    with db.connection() as conn:
        row = conn.execute(
            "SELECT accounts.id, accounts.username FROM account_sessions "
            "JOIN accounts ON accounts.id = account_sessions.account_id "
            "WHERE token_digest = %s AND expires_at > now()",
            (digest,),
        ).fetchone()
        return SessionAccount(*row) if row else None


def revoke_session(db: Database, digest: bytes) -> None:
    with db.connection() as conn:
        conn.execute("DELETE FROM account_sessions WHERE token_digest = %s", (digest,))
