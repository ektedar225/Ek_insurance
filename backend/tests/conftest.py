"""Shared test fixtures.

`app.database` builds its engine once at import time from DATABASE_URL, so the
environment variable must be set before any app module is imported, and every
test module must share one engine and one seeded database.
"""

import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
os.environ["DATABASE_URL"] = "sqlite:///./test_ek_insurance.db"

from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.seed import seed_all  # noqa: E402


@pytest.fixture(scope="session")
def client():
    db_file = Path("./test_ek_insurance.db")
    if db_file.exists():
        db_file.unlink()
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    seed_all(db, force_reset=True)
    db.close()

    with TestClient(app) as c:
        yield c

    if db_file.exists():
        db_file.unlink()


def email_for_role(role: str) -> str:
    """Look the demo account up by role rather than hard-coding an address.

    Seed e-mail addresses carry the product name, so resolving by role keeps
    the suite working if the brand in the seed data changes.
    """
    db = SessionLocal()
    try:
        from app.models import User

        user = (
            db.query(User)
            .filter(User.role == role, User.email.like("%@%"))
            .order_by(User.id)
            .first()
        )
        assert user is not None, f"no seeded user with role {role}"
        return user.email
    finally:
        db.close()


def login(client: TestClient, email: str, password: str = "Demo@1234") -> str:
    res = client.post("/api/auth/login", json={"identifier": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def login_as(client: TestClient, role: str, password: str = "Demo@1234") -> str:
    """Sign in as the seeded demo account for `role`."""
    return login(client, email_for_role(role), password)
