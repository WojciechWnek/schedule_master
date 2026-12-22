"""auto_schedule must read the database a constant number of times, not once per employee/day/candidate."""
from datetime import UTC, datetime

from sqlalchemy import event

from app.models import Role, User
from app.schemas import ScheduleMode
from app.services.autoschedule import auto_schedule
from tests.conftest import Session, engine


def _run(tag: str, employees: int):
    """Add `employees` people with preferences, auto-schedule in coverage mode; return (shifts created, SELECTs issued)."""
    reads = []

    def record(conn, cursor, statement, *args):
        if statement.lstrip().upper().startswith("SELECT"):
            reads.append(statement)

    with Session() as db:
        for i in range(employees):
            db.add(User(email=f"{tag}{i}@x.com", name=f"{tag}{i}", hashed_password="x", role=Role.employee,
                        preferred_shift=1 + i % 2, preferred_days=[0, 1, 2, 3, 4]))
        db.commit()
        event.listen(engine, "before_cursor_execute", record)
        try:
            created, _, _ = auto_schedule(db, datetime(2030, 1, 7, tzinfo=UTC), ScheduleMode.coverage, 1)
        finally:
            event.remove(engine, "before_cursor_execute", record)
        db.rollback()  # the fixture's tables are shared; don't keep the generated shifts
    return len(created), len(reads)


def test_auto_schedule_reads_are_constant_in_headcount(client):
    small_created, small_reads = _run("small", 3)
    large_created, large_reads = _run("large", 40)
    assert large_created > small_created  # the bigger run really did more work...
    assert small_reads == large_reads == 4  # ...with the same four reads: employees, shift types, the week's shifts, time off
