#!/usr/bin/env python3
"""Local SQLite API for the Northstar demo banking ledger.

Run with ``npm run api`` alongside the Vite frontend. Set both
BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD to create the first admin.
Use APP_ENV=production behind HTTPS so session cookies are marked Secure.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import time
import threading
from decimal import Decimal, InvalidOperation
from datetime import datetime, timezone
from http import HTTPStatus
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent
DATABASE_PATH = Path(os.environ.get("DATABASE_PATH", ROOT / "data" / "northstar.sqlite3"))
SESSION_SECONDS = 12 * 60 * 60
MAX_REQUEST_BYTES = 16_384
PASSWORD_MIN_LENGTH = 12
EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
ALLOWED_ORIGINS = {
    origin.strip()
    for origin in os.environ.get(
        "ALLOWED_ORIGINS", "http://127.0.0.1:5173,http://localhost:5173"
    ).split(",")
    if origin.strip()
}
SECURE_COOKIE = os.environ.get(
    "COOKIE_SECURE", "1" if os.environ.get("APP_ENV") == "production" else "0"
) == "1"
LOGIN_LIMIT = 5
LOGIN_WINDOW_SECONDS = 15 * 60
LOGIN_ATTEMPTS: dict[tuple[str, str], list[int]] = {}
LOGIN_ATTEMPTS_LOCK = threading.Lock()

os.umask(0o077)


def connect_db() -> sqlite3.Connection:
    DATABASE_PATH.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    connection = sqlite3.connect(DATABASE_PATH, timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    connection.execute("PRAGMA busy_timeout = 10000")
    return connection


def hash_password(password: str, salt: bytes | None = None) -> tuple[bytes, bytes]:
    salt = salt or secrets.token_bytes(16)
    digest = hashlib.scrypt(
        password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1, dklen=64, maxmem=128 * 1024 * 1024
    )
    return salt, digest


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def initialize_database() -> None:
    with connect_db() as connection:
        connection.execute("PRAGMA journal_mode = WAL")
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY,
                email TEXT NOT NULL UNIQUE COLLATE NOCASE,
                password_salt BLOB NOT NULL,
                password_hash BLOB NOT NULL,
                role TEXT NOT NULL CHECK (role IN ('admin', 'user')),
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS sessions (
                token_hash BLOB PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                expires_at INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
            CREATE TABLE IF NOT EXISTS accounts (
                id INTEGER PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                label TEXT NOT NULL,
                account_type TEXT NOT NULL CHECK (account_type IN ('checking', 'savings')),
                account_number TEXT NOT NULL UNIQUE,
                balance_cents INTEGER NOT NULL DEFAULT 0 CHECK (balance_cents >= 0),
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS transfers (
                id INTEGER PRIMARY KEY,
                sender_user_id INTEGER NOT NULL REFERENCES users(id),
                recipient_user_id INTEGER NOT NULL REFERENCES users(id),
                amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS transactions (
                id INTEGER PRIMARY KEY,
                transfer_id INTEGER REFERENCES transfers(id) ON DELETE SET NULL,
                account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
                direction TEXT NOT NULL CHECK (direction IN ('credit', 'debit')),
                amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
                description TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS transactions_account_time
                ON transactions(account_id, created_at DESC, id DESC);
            """
        )
        connection.execute("DELETE FROM sessions WHERE expires_at <= ?", (int(time.time()),))
    bootstrap_admin()
    DATABASE_PATH.chmod(0o600)


def bootstrap_admin() -> None:
    email = os.environ.get("BOOTSTRAP_ADMIN_EMAIL", "").strip().lower()
    password = os.environ.get("BOOTSTRAP_ADMIN_PASSWORD", "")
    if bool(email) != bool(password):
        raise RuntimeError("Set both BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD to bootstrap an admin.")
    if not email:
        return
    if not EMAIL_PATTERN.fullmatch(email) or len(email) > 254:
        raise RuntimeError("BOOTSTRAP_ADMIN_EMAIL must be a valid email address.")
    if len(password) < PASSWORD_MIN_LENGTH or len(password) > 128:
        raise RuntimeError("BOOTSTRAP_ADMIN_PASSWORD must be between 12 and 128 characters.")

    salt, digest = hash_password(password)
    with connect_db() as connection:
        existing = connection.execute("SELECT role FROM users WHERE email = ?", (email,)).fetchone()
        if existing:
            if existing["role"] != "admin":
                raise RuntimeError("Bootstrap admin email already belongs to a non-admin account.")
            return
        connection.execute(
            "INSERT INTO users (email, password_salt, password_hash, role, created_at) VALUES (?, ?, ?, 'admin', ?)",
            (email, salt, digest, utc_now()),
        )
        admin_id = connection.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()["id"]
        create_accounts(connection, admin_id)


def create_accounts(connection: sqlite3.Connection, user_id: int) -> None:
    # These are fictional demo balances, not representations of deposited funds.
    now = utc_now()
    connection.execute(
        "INSERT INTO accounts (user_id, label, account_type, account_number, balance_cents, created_at) "
        "VALUES (?, 'Everyday Checking', 'checking', ?, 842050, ?)",
        (user_id, secrets.token_hex(4), now),
    )
    connection.execute(
        "INSERT INTO accounts (user_id, label, account_type, account_number, balance_cents, created_at) "
        "VALUES (?, 'High-Yield Savings', 'savings', ?, 1626000, ?)",
        (user_id, secrets.token_hex(4), now),
    )


class TransferError(Exception):
    def __init__(self, status: HTTPStatus, message: str):
        super().__init__(message)
        self.status = status


def apply_demo_transfer(
    connection: sqlite3.Connection,
    sender_user_id: int,
    source_account_id: int,
    recipient_email: str,
    recipient_account_type: str,
    amount_cents: int,
) -> None:
    with connection:
        connection.execute("BEGIN IMMEDIATE")
        source = connection.execute(
            "SELECT * FROM accounts WHERE id = ? AND user_id = ?",
            (source_account_id, sender_user_id),
        ).fetchone()
        recipient = connection.execute(
            "SELECT users.id AS user_id, accounts.id AS account_id "
            "FROM users JOIN accounts ON accounts.user_id = users.id "
            "WHERE users.email = ? AND accounts.account_type = ?",
            (recipient_email.strip().lower(), recipient_account_type),
        ).fetchone()
        if source is None or recipient is None:
            raise TransferError(HTTPStatus.BAD_REQUEST, "Choose an account and a registered recipient.")
        if source["id"] == recipient["account_id"]:
            raise TransferError(HTTPStatus.BAD_REQUEST, "Choose a different destination account.")
        if source["balance_cents"] < amount_cents:
            raise TransferError(HTTPStatus.CONFLICT, "Insufficient demo balance.")
        now = utc_now()
        transfer = connection.execute(
            "INSERT INTO transfers (sender_user_id, recipient_user_id, amount_cents, created_at) "
            "VALUES (?, ?, ?, ?)",
            (sender_user_id, recipient["user_id"], amount_cents, now),
        )
        transfer_id = transfer.lastrowid
        connection.execute(
            "UPDATE accounts SET balance_cents = balance_cents - ? WHERE id = ?",
            (amount_cents, source["id"]),
        )
        connection.execute(
            "UPDATE accounts SET balance_cents = balance_cents + ? WHERE id = ?",
            (amount_cents, recipient["account_id"]),
        )
        connection.execute(
            "INSERT INTO transactions (transfer_id, account_id, direction, amount_cents, description, created_at) "
            "VALUES (?, ?, 'debit', ?, ?, ?)",
            (transfer_id, source["id"], amount_cents, f"Transfer to {recipient_email.strip().lower()}", now),
        )
        connection.execute(
            "INSERT INTO transactions (transfer_id, account_id, direction, amount_cents, description, created_at) "
            "VALUES (?, ?, 'credit', ?, ?, ?)",
            (transfer_id, recipient["account_id"], amount_cents, f"Transfer from user {sender_user_id}", now),
        )


def session_token_hash(token: str) -> bytes:
    return hashlib.sha256(token.encode("ascii")).digest()


def public_user(row: sqlite3.Row) -> dict[str, object]:
    return {"id": row["id"], "email": row["email"], "role": row["role"]}


class ApiHandler(BaseHTTPRequestHandler):
    server_version = "NorthstarDemoAPI"
    sys_version = ""

    def log_message(self, _format: str, *_args: object) -> None:
        # Avoid writing request details that could contain user-supplied data.
        return

    def end_headers(self) -> None:
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_json(self, status: HTTPStatus, body: dict[str, object], headers: dict[str, str] | None = None) -> None:
        encoded = json.dumps(body, separators=(",", ":")).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        for name, value in (headers or {}).items():
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(encoded)

    def parse_body(self) -> dict[str, object]:
        raw_length = self.headers.get("Content-Length", "")
        try:
            length = int(raw_length)
        except ValueError as exc:
            raise ValueError("A valid Content-Length header is required.") from exc
        if length < 1 or length > MAX_REQUEST_BYTES:
            raise ValueError("Request body must be between 1 and 16384 bytes.")
        if self.headers.get_content_type() != "application/json":
            raise ValueError("Content-Type must be application/json.")
        try:
            value = json.loads(self.rfile.read(length))
        except (ValueError, UnicodeDecodeError) as exc:
            raise ValueError("Request body must contain valid JSON.") from exc
        if not isinstance(value, dict):
            raise ValueError("Request body must be a JSON object.")
        return value

    def require_same_origin(self) -> bool:
        origin = self.headers.get("Origin")
        if origin is not None and origin not in ALLOWED_ORIGINS:
            self.send_json(HTTPStatus.FORBIDDEN, {"error": "Request origin is not allowed."})
            return False
        return True

    def current_user(self, connection: sqlite3.Connection) -> sqlite3.Row | None:
        cookie = SimpleCookie()
        try:
            cookie.load(self.headers.get("Cookie", ""))
        except CookieError:
            return None
        morsel = cookie.get("northstar_session")
        if not morsel or len(morsel.value) != 64:
            return None
        session_hash = session_token_hash(morsel.value)
        row = connection.execute(
            "SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id "
            "WHERE sessions.token_hash = ? AND sessions.expires_at > ?",
            (session_hash, int(time.time())),
        ).fetchone()
        return row

    def create_session(self, connection: sqlite3.Connection, user_id: int) -> str:
        token = secrets.token_hex(32)
        connection.execute(
            "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
            (session_token_hash(token), user_id, int(time.time()) + SESSION_SECONDS),
        )
        secure = "; Secure" if SECURE_COOKIE else ""
        return (
            f"northstar_session={token}; Path=/; Max-Age={SESSION_SECONDS}; "
            f"HttpOnly; SameSite=Strict{secure}"
        )

    def account_payload(self, connection: sqlite3.Connection, user_id: int) -> list[dict[str, object]]:
        return [
            {
                "id": row["id"],
                "label": row["label"],
                "type": row["account_type"],
                "number": row["account_number"][-4:],
                "balance_cents": row["balance_cents"],
            }
            for row in connection.execute(
                "SELECT id, label, account_type, account_number, balance_cents "
                "FROM accounts WHERE user_id = ? ORDER BY id",
                (user_id,),
            ).fetchall()
        ]

    def dashboard_payload(self, connection: sqlite3.Connection, user: sqlite3.Row) -> dict[str, object]:
        accounts = self.account_payload(connection, user["id"])
        account_ids = [account["id"] for account in accounts]
        transactions: list[dict[str, object]] = []
        if account_ids:
            placeholders = ",".join("?" for _ in account_ids)
            rows = connection.execute(
                f"SELECT transactions.id, transactions.direction, transactions.amount_cents, "
                f"transactions.description, transactions.created_at "
                f"FROM transactions WHERE transactions.account_id IN ({placeholders}) "
                "ORDER BY transactions.created_at DESC, transactions.id DESC LIMIT 20",
                account_ids,
            ).fetchall()
            transactions = [
                {
                    "id": row["id"],
                    "name": row["description"],
                    "detail": "Demo transfer",
                    "amount_cents": row["amount_cents"],
                    "direction": row["direction"],
                    "date": row["created_at"],
                    "category": "Transfer",
                }
                for row in rows
            ]
        return {"user": public_user(user), "accounts": accounts, "transactions": transactions}

    def do_GET(self) -> None:
        path = urlparse(self.path).path
        with connect_db() as connection:
            if path == "/api/health":
                self.send_json(HTTPStatus.OK, {"status": "ok", "mode": "demo"})
                return
            user = self.current_user(connection)
            if path == "/api/me":
                if user is None:
                    self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Sign in to continue."})
                    return
                self.send_json(HTTPStatus.OK, self.dashboard_payload(connection, user))
                return
            if path == "/api/admin/users":
                if user is None or user["role"] != "admin":
                    self.send_json(HTTPStatus.FORBIDDEN, {"error": "Admin access is required."})
                    return
                users = connection.execute(
                    "SELECT id, email, role, created_at FROM users ORDER BY id"
                ).fetchall()
                self.send_json(
                    HTTPStatus.OK,
                    {"users": [{"id": row["id"], "email": row["email"], "role": row["role"], "created_at": row["created_at"]} for row in users]},
                )
                return
        self.send_json(HTTPStatus.NOT_FOUND, {"error": "Not found."})

    def do_POST(self) -> None:
        path = urlparse(self.path).path
        if path not in {"/api/auth/register", "/api/auth/login", "/api/auth/logout", "/api/transfers"}:
            self.send_json(HTTPStatus.NOT_FOUND, {"error": "Not found."})
            return
        if not self.require_same_origin():
            return
        try:
            body = self.parse_body() if path != "/api/auth/logout" else {}
        except ValueError as exc:
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
            return

        with connect_db() as connection:
            if path == "/api/auth/register":
                self.register(connection, body)
            elif path == "/api/auth/login":
                self.login(connection, body)
            elif path == "/api/auth/logout":
                self.logout(connection)
            elif path == "/api/transfers":
                self.transfer(connection, body)

    def register(self, connection: sqlite3.Connection, body: dict[str, object]) -> None:
        email = body.get("email")
        password = body.get("password")
        if not isinstance(email, str) or not isinstance(password, str):
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Email and password are required."})
            return
        email = email.strip().lower()
        if len(email) > 254 or not EMAIL_PATTERN.fullmatch(email):
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Enter a valid email address."})
            return
        if len(password) < PASSWORD_MIN_LENGTH or len(password) > 128:
            self.send_json(
                HTTPStatus.BAD_REQUEST,
                {"error": f"Password must be between {PASSWORD_MIN_LENGTH} and 128 characters."},
            )
            return
        salt, digest = hash_password(password)
        try:
            with connection:
                cursor = connection.execute(
                    "INSERT INTO users (email, password_salt, password_hash, role, created_at) "
                    "VALUES (?, ?, ?, 'user', ?)",
                    (email, salt, digest, utc_now()),
                )
                user_id = cursor.lastrowid
                if user_id is None:
                    raise RuntimeError("Could not create user.")
                create_accounts(connection, user_id)
                cookie = self.create_session(connection, user_id)
        except sqlite3.IntegrityError:
            self.send_json(HTTPStatus.CONFLICT, {"error": "An account with that email already exists."})
            return
        user = connection.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        self.send_json(
            HTTPStatus.CREATED,
            self.dashboard_payload(connection, user),
            {"Set-Cookie": cookie},
        )

    def login(self, connection: sqlite3.Connection, body: dict[str, object]) -> None:
        email = body.get("email")
        password = body.get("password")
        if not isinstance(email, str) or not isinstance(password, str):
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Email and password are required."})
            return
        email = email.strip().lower()
        if len(email) > 254 or len(password) > 128:
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Email or password is incorrect."})
            return
        attempt_key = (self.client_address[0], email[:254])
        now = int(time.time())
        with LOGIN_ATTEMPTS_LOCK:
            attempts = [attempt for attempt in LOGIN_ATTEMPTS.get(attempt_key, []) if now - attempt < LOGIN_WINDOW_SECONDS]
            LOGIN_ATTEMPTS[attempt_key] = attempts
            blocked = len(attempts) >= LOGIN_LIMIT
        if blocked:
            self.send_json(HTTPStatus.TOO_MANY_REQUESTS, {"error": "Too many sign-in attempts. Try again in 15 minutes."})
            return
        user = connection.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        salt = user["password_salt"] if user else bytes(16)
        expected = user["password_hash"] if user else bytes(64)
        _, actual = hash_password(password, salt)
        if user is None or not hmac.compare_digest(expected, actual):
            with LOGIN_ATTEMPTS_LOCK:
                LOGIN_ATTEMPTS[attempt_key] = [*LOGIN_ATTEMPTS.get(attempt_key, []), now]
            self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Email or password is incorrect."})
            return
        with LOGIN_ATTEMPTS_LOCK:
            LOGIN_ATTEMPTS.pop(attempt_key, None)
        with connection:
            cookie = self.create_session(connection, user["id"])
        self.send_json(
            HTTPStatus.OK,
            self.dashboard_payload(connection, user),
            {"Set-Cookie": cookie},
        )

    def logout(self, connection: sqlite3.Connection) -> None:
        cookie = SimpleCookie()
        try:
            cookie.load(self.headers.get("Cookie", ""))
        except CookieError:
            cookie = SimpleCookie()
        morsel = cookie.get("northstar_session")
        if morsel and len(morsel.value) == 64:
            with connection:
                connection.execute(
                    "DELETE FROM sessions WHERE token_hash = ?",
                    (session_token_hash(morsel.value),),
                )
        secure = "; Secure" if SECURE_COOKIE else ""
        self.send_json(
            HTTPStatus.OK,
            {"message": "Signed out."},
            {"Set-Cookie": f"northstar_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict{secure}"},
        )

    def transfer(self, connection: sqlite3.Connection, body: dict[str, object]) -> None:
        user = self.current_user(connection)
        if user is None:
            self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Sign in to continue."})
            return
        account_id = body.get("from_account_id")
        recipient_email = body.get("recipient_email")
        recipient_account_type = body.get("recipient_account_type")
        amount = body.get("amount")
        if isinstance(amount, bool) or not isinstance(amount, (int, float, str)):
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Enter a valid transfer amount."})
            return
        if not isinstance(recipient_email, str) or not recipient_email.strip():
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Enter a recipient email address."})
            return
        if recipient_account_type not in {"checking", "savings"}:
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Choose a destination account."})
            return
        try:
            parsed_amount = Decimal(str(amount))
        except InvalidOperation:
            parsed_amount = Decimal("NaN")
        if not parsed_amount.is_finite() or parsed_amount <= 0 or parsed_amount > 100_000:
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Transfer amount must be between $0.01 and $100,000."})
            return
        cents = parsed_amount * 100
        if cents != cents.to_integral_value():
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Transfer amounts can have at most two decimal places."})
            return
        amount_cents = int(cents)
        if amount_cents <= 0:
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Transfer amount must be between $0.01 and $100,000."})
            return
        if not isinstance(account_id, int) or isinstance(account_id, bool):
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Choose a source account."})
            return
        try:
            apply_demo_transfer(
                connection,
                user["id"],
                account_id,
                recipient_email,
                recipient_account_type,
                amount_cents,
            )
        except TransferError as exc:
            self.send_json(exc.status, {"error": str(exc)})
            return
        fresh_user = connection.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
        self.send_json(
            HTTPStatus.CREATED,
            {"message": "Demo transfer recorded. No real funds were moved.", **self.dashboard_payload(connection, fresh_user)},
        )


def main() -> None:
    initialize_database()
    host = os.environ.get("API_HOST", "127.0.0.1")
    port = int(os.environ.get("API_PORT", "8000"))
    server = ThreadingHTTPServer((host, port), ApiHandler)
    print(f"Northstar demo API listening on http://{host}:{port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
