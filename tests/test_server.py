import hmac
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import server

TEST_PASSWORD = "test-only-password-not-for-use"


class HandlerStub:
    client_address = ("127.0.0.1", 12345)

    def __init__(self, user_id=None):
        self.response = None
        self.user_id = user_id

    def create_session(self, _connection, _user_id):
        return "northstar_session=test; HttpOnly; SameSite=Strict"

    def current_user(self, connection):
        if self.user_id is None:
            return None
        return connection.execute("SELECT * FROM users WHERE id = ?", (self.user_id,)).fetchone()

    def account_payload(self, connection, user_id):
        return server.ApiHandler.account_payload(self, connection, user_id)

    def dashboard_payload(self, connection, user):
        return server.ApiHandler.dashboard_payload(self, connection, user)

    def send_json(self, status, body, headers=None):
        self.response = (status, body, headers or {})


class DemoLedgerTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.original_database_path = server.DATABASE_PATH
        server.DATABASE_PATH = Path(self.temp_dir.name) / "test.sqlite3"
        with patch.object(server, "bootstrap_admin"):
            server.initialize_database()

    def tearDown(self):
        server.DATABASE_PATH = self.original_database_path
        self.temp_dir.cleanup()

    def create_user(self, email):
        salt, password_hash = server.hash_password(TEST_PASSWORD)
        with server.connect_db() as connection:
            cursor = connection.execute(
                "INSERT INTO users (email, password_salt, password_hash, role, created_at) "
                "VALUES (?, ?, ?, 'user', ?)",
                (email, salt, password_hash, server.utc_now()),
            )
            server.create_accounts(connection, cursor.lastrowid)
            return cursor.lastrowid

    def test_password_hashes_are_salted_and_verifiable(self):
        password = TEST_PASSWORD
        salt_a, hash_a = server.hash_password(password)
        salt_b, hash_b = server.hash_password(password)

        self.assertNotEqual(salt_a, salt_b)
        self.assertNotEqual(hash_a, hash_b)
        _, verified = server.hash_password(password, salt_a)
        self.assertTrue(hmac.compare_digest(hash_a, verified))
        self.assertFalse(hmac.compare_digest(hash_a, server.hash_password("wrong password", salt_a)[1]))

    def test_database_stores_only_password_hash_and_public_user_hides_it(self):
        user_id = self.create_user("private@example.test")
        with server.connect_db() as connection:
            stored = connection.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            self.assertNotEqual(stored["password_hash"], TEST_PASSWORD.encode())
            self.assertNotIn("password_hash", server.public_user(stored))
            self.assertNotIn("password_salt", server.public_user(stored))

    def test_registration_and_login_persist_hashed_credentials(self):
        handler = HandlerStub()
        body = {"email": "new-user@example.test", "password": "a much longer password"}
        with server.connect_db() as connection:
            server.ApiHandler.register(handler, connection, body)
            self.assertEqual(handler.response[0], server.HTTPStatus.CREATED)
            self.assertIn("northstar_session", handler.response[2]["Set-Cookie"])
            self.assertNotIn("password_hash", handler.response[1]["user"])

            stored = connection.execute(
                "SELECT password_salt, password_hash FROM users WHERE email = ?",
                ("new-user@example.test",),
            ).fetchone()
            self.assertNotEqual(stored["password_hash"], body["password"].encode())
            server.ApiHandler.login(handler, connection, body)
            self.assertEqual(handler.response[0], server.HTTPStatus.OK)

    def test_demo_transfer_debits_and_credits_accounts_atomically(self):
        sender_id = self.create_user("sender@example.test")
        recipient_id = self.create_user("recipient@example.test")
        handler = HandlerStub(sender_id)
        with server.connect_db() as connection:
            sender_checking = connection.execute(
                "SELECT id FROM accounts WHERE user_id = ? AND account_type = 'checking'", (sender_id,)
            ).fetchone()["id"]
            recipient_savings = connection.execute(
                "SELECT id FROM accounts WHERE user_id = ? AND account_type = 'savings'", (recipient_id,)
            ).fetchone()["id"]

            server.ApiHandler.transfer(handler, connection, {
                "from_account_id": sender_checking,
                "recipient_email": "recipient@example.test",
                "recipient_account_type": "savings",
                "amount": "12.34",
            })
            self.assertEqual(handler.response[0], server.HTTPStatus.CREATED)
            self.assertIn("No real funds were moved", handler.response[1]["message"])

            balances = connection.execute(
                "SELECT id, balance_cents FROM accounts WHERE id IN (?, ?)",
                (sender_checking, recipient_savings),
            ).fetchall()
            self.assertEqual({row["id"]: row["balance_cents"] for row in balances}, {
                sender_checking: 840816,
                recipient_savings: 1627234,
            })
            entries = connection.execute(
                "SELECT direction, amount_cents FROM transactions ORDER BY id"
            ).fetchall()
            self.assertEqual([(row["direction"], row["amount_cents"]) for row in entries], [
                ("debit", 1234),
                ("credit", 1234),
            ])

    def test_insufficient_demo_balance_rolls_back_without_ledger_entries(self):
        sender_id = self.create_user("sender@example.test")
        recipient_id = self.create_user("recipient@example.test")
        with server.connect_db() as connection:
            sender_checking = connection.execute(
                "SELECT id FROM accounts WHERE user_id = ? AND account_type = 'checking'", (sender_id,)
            ).fetchone()["id"]
            with self.assertRaises(server.TransferError) as error:
                server.apply_demo_transfer(
                    connection, sender_id, sender_checking, "recipient@example.test", "checking", 9_000_000
                )
            self.assertEqual(error.exception.status, server.HTTPStatus.CONFLICT)
            self.assertEqual(connection.execute("SELECT COUNT(*) FROM transfers").fetchone()[0], 0)
            self.assertEqual(connection.execute("SELECT COUNT(*) FROM transactions").fetchone()[0], 0)


if __name__ == "__main__":
    unittest.main()
