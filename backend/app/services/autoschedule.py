"""Automatic weekly scheduling from user preferences.

Shift 1 / shift 2 map to fixed hours (see Settings). Existing shifts are never changed.
Callers own the transaction: this only adds + flushes, the router commits.
"""
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..models import Role, Shift, User
from ..schemas import ScheduleMode
from .conflicts import _aware, _hours_in_window, find_overlap, hour_warnings

DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
SHIFT_NAMES = {1: "1st shift", 2: "2nd shift"}


def _window(week_start: datetime, day: int, shift: int) -> tuple[datetime, datetime]:
    a, b = {1: (settings.shift1_start_hour, settings.shift1_end_hour),
            2: (settings.shift2_start_hour, settings.shift2_end_hour)}[shift]
    midnight = (week_start + timedelta(days=day)).replace(hour=0, minute=0, second=0, microsecond=0)
    return (midnight + timedelta(hours=a)).astimezone(timezone.utc), (midnight + timedelta(hours=b)).astimezone(timezone.utc)


def _is_covered(db: Session, start: datetime, end: datetime) -> bool:
    """True if the union of everyone's shifts covers [start, end) with no gap."""
    shifts = db.scalars(select(Shift).where(Shift.start < end, Shift.end > start).order_by(Shift.start)).all()
    cur = start
    for s in shifts:
        a, b = _aware(s.start), _aware(s.end)
        if a > cur:
            return False
        cur = max(cur, b)
        if cur >= end:
            return True
    return cur >= end


def _add(db: Session, emp: User, start: datetime, end: datetime, created_by: int, out: list[Shift]) -> Shift:
    warnings = hour_warnings(db, emp.id, start, end)
    shift = Shift(employee_id=emp.id, start=start, end=end, position="", created_by=created_by)
    db.add(shift)
    db.flush()  # so later overlap/hour/coverage queries see it
    shift.warnings = warnings  # transient attribute picked up by ShiftOut
    out.append(shift)
    return shift


def auto_schedule(db: Session, week_start: datetime, mode: ScheduleMode, manager_id: int):
    employees = db.scalars(
        select(User).where(User.is_active.is_(True), User.role == Role.employee).order_by(User.id)).all()
    created: list[Shift] = []
    skipped: list[str] = []
    uncovered: list[str] = []

    # Phase 1 (both modes): each person's preferred shift on each preferred day.
    for emp in employees:
        if not emp.preferred_shift or not emp.preferred_days:
            skipped.append(f"{emp.name}: no preferences set")
            continue
        for day in sorted(emp.preferred_days):
            start, end = _window(week_start, day, emp.preferred_shift)
            label = f"{emp.name} {DAY_NAMES[day]} {SHIFT_NAMES[emp.preferred_shift]}"
            if find_overlap(db, emp.id, start, end):
                skipped.append(f"{label}: overlaps an existing shift")
                continue
            _add(db, emp, start, end, manager_id, created)

    # Phase 2 (coverage only): make sure every shift of every day has someone on it.
    if mode == ScheduleMode.coverage:
        week_lo = week_start.astimezone(timezone.utc)
        week_hi = (week_start + timedelta(days=7)).astimezone(timezone.utc)
        for day in range(7):
            for shift_no in (1, 2):
                start, end = _window(week_start, day, shift_no)
                if _is_covered(db, start, end):
                    continue
                candidates = [
                    e for e in employees
                    if not find_overlap(db, e.id, start, end) and not hour_warnings(db, e.id, start, end)
                ]
                if not candidates:
                    uncovered.append(f"{DAY_NAMES[day]} {SHIFT_NAMES[shift_no]}: nobody available within hour limits")
                    continue
                # Prefer people who like this shift, then whoever has the fewest hours this week.
                best = min(candidates, key=lambda e: (
                    e.preferred_shift != shift_no, _hours_in_window(db, e.id, week_lo, week_hi, None), e.id))
                _add(db, best, start, end, manager_id, created)
    return created, skipped, uncovered
