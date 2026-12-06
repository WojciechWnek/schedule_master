"""Runs only against a real Postgres (set TEST_DATABASE_URL, e.g. in CI). SQLite can't enforce what these check:
the migrations apply cleanly to Postgres, and the shifts table rejects overlapping / inverted shifts itself.

The database is WIPED first, so the name must end in `_test`.
"""
import os
import subprocess
import sys
import threading
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import IntegrityError

URL = os.environ.get("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(not URL, reason="TEST_DATABASE_URL not set (Postgres-only tests)")
BACKEND = Path(__file__).resolve().parent.parent
T0 = datetime(2030, 1, 7, 8, tzinfo=UTC)


def _alembic(*args):
    env = {**os.environ, "DATABASE_URL": URL}
    out = subprocess.run([sys.executable, "-m", "alembic", *args], cwd=BACKEND, env=env, capture_output=True, text=True)
    assert out.returncode == 0, out.stdout + out.stderr
    return out.stdout + out.stderr


@pytest.fixture(scope="module")
def engine():
    assert make_url(URL).database.endswith("_test"), "refusing to wipe a database whose name doesn't end in _test"
    eng = create_engine(URL)
    with eng.begin() as c:
        c.execute(text("DROP SCHEMA public CASCADE"))
        c.execute(text("CREATE SCHEMA public"))
    _alembic("upgrade", "head")
    with eng.begin() as c:
        c.execute(text("INSERT INTO users (email, name, hashed_password, role, is_active) VALUES "
                       "('a@x.com','A','x','employee',true), ('b@x.com','B','x','employee',true)"))
    yield eng
    eng.dispose()


def _insert(conn, emp, start, end):
    conn.execute(text('INSERT INTO shifts (employee_id, start, "end", position) VALUES (:e, :s, :n, \'\')'),
                 {"e": emp, "s": start, "n": end})


def test_models_and_migrations_agree(engine):
    assert "No new upgrade operations detected" in _alembic("check")


def test_overlapping_shift_for_same_employee_is_rejected(engine):
    with engine.begin() as c:
        _insert(c, 1, T0, T0 + timedelta(hours=8))
    with pytest.raises(IntegrityError, match="ex_shifts_no_overlap"):
        with engine.begin() as c:
            _insert(c, 1, T0 + timedelta(hours=4), T0 + timedelta(hours=12))


def test_adjacent_and_other_employee_shifts_are_allowed(engine):
    with engine.begin() as c:
        _insert(c, 1, T0 + timedelta(hours=8), T0 + timedelta(hours=16))  # starts exactly when the other ends
        _insert(c, 2, T0, T0 + timedelta(hours=8))  # same hours, different employee


def test_end_must_be_after_start(engine):
    with pytest.raises(IntegrityError, match="ck_shifts_end_after_start"):
        with engine.begin() as c:
            _insert(c, 2, T0 + timedelta(days=3), T0 + timedelta(days=3))


def test_concurrent_overlapping_inserts_only_one_wins(engine):
    start, end = T0 + timedelta(days=10), T0 + timedelta(days=10, hours=8)
    barrier, results = threading.Barrier(2), []

    def worker():
        try:
            with engine.begin() as c:
                barrier.wait(timeout=10)  # both transactions are open before either commits
                _insert(c, 1, start, end)
            results.append("ok")
        except IntegrityError:
            results.append("rejected")

    threads = [threading.Thread(target=worker) for _ in range(2)]
    [t.start() for t in threads]
    [t.join(timeout=30) for t in threads]
    assert sorted(results) == ["ok", "rejected"]


def test_downgrade_and_upgrade_round_trip(engine):
    _alembic("downgrade", "0003")
    _alembic("upgrade", "head")
    assert "No new upgrade operations detected" in _alembic("check")
