"""Automatic weekly scheduling from user preferences.

The shifts to fill are the manager-configured shift types. Existing shifts are never changed.
Callers own the transaction: this only adds + flushes, the router commits.

Performance: every shift that can matter is loaded in ONE query up front and the overlap, hour-limit and coverage
checks run in memory against per-employee span lists, which grow as shifts are added. (The straightforward version
queried per employee, per day and per candidate, so the query count grew with headcount.) The checks use the same
rules as services/conflicts.py: overlap = hard skip, hour limits = candidate is passed over, coverage = union of
everyone's shifts.
"""
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Role, Shift, ShiftType, User
from ..schemas import ScheduleMode
from .conflicts import Roster, _week_bounds
from .timeoff import days_off

DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


def _window(week_start: datetime, day: int, shift_type: ShiftType) -> tuple[datetime, datetime]:
    midnight = (week_start + timedelta(days=day)).replace(hour=0, minute=0, second=0, microsecond=0)

    def at(clock: str) -> timedelta:
        hours, minutes = clock.split(":")
        return timedelta(hours=int(hours), minutes=int(minutes))

    start, end = at(shift_type.start_time), at(shift_type.end_time)
    if end <= start:
        end += timedelta(days=1)  # overnight
    return (midnight + start).astimezone(UTC), (midnight + end).astimezone(UTC)


def auto_schedule(db: Session, week_start: datetime, mode: ScheduleMode, manager_id: int):
    employees = db.scalars(
        select(User).where(User.is_active.is_(True), User.role == Role.employee).order_by(User.id)).all()
    created: list[Shift] = []
    skipped: list[str] = []
    uncovered: list[str] = []

    shift_types = db.scalars(select(ShiftType).order_by(ShiftType.start_time, ShiftType.id)).all()
    by_id = {t.id: t for t in shift_types}

    # One query for everything the checks can look at: all shifts in the ISO weeks the windows touch (hour limits
    # are per UTC day/week) plus the visible week itself (the coverage tie-break counts hours in it).
    windows = {(d, t.id): _window(week_start, d, t) for d in range(7) for t in shift_types}
    week_lo = week_start.astimezone(UTC)
    week_hi = (week_start + timedelta(days=7)).astimezone(UTC)
    lo, hi = _week_bounds(min((w[0] for w in windows.values()), default=week_lo), max((w[1] for w in windows.values()), default=week_hi))
    lo, hi = min(lo, week_lo), max(hi, week_hi)
    roster = Roster(list(db.scalars(select(Shift).where(Shift.start < hi, Shift.end > lo))),
                    days_off(db, {e.id for e in employees}, lo, hi))

    def add(emp: User, start: datetime, end: datetime) -> None:
        warnings = roster.warnings(emp.id, start, end)  # before the shift joins the roster, as when saving one
        shift = Shift(employee_id=emp.id, start=start, end=end, position="", created_by=manager_id)
        shift.warnings = warnings  # transient attribute picked up by ShiftOut
        db.add(shift)
        roster.add(emp.id, start, end)  # later overlap/hour/coverage checks see it
        created.append(shift)

    # Phase 1 (both modes): each person's shift on each of their days: what a manager set, else their own preference.
    for emp in employees:
        shift_no, days = emp.effective_shift, emp.effective_days
        if shift_no not in by_id or not days:
            skipped.append(f"{emp.name}: no preferences set")
            continue
        for day in sorted(days):
            start, end = windows[(day, shift_no)]
            label = f"{emp.name} {DAY_NAMES[day]} {by_id[shift_no].name}"
            if roster.overlaps(emp.id, start, end):
                skipped.append(f"{label}: overlaps an existing shift")
                continue
            if roster.is_off(emp.id, start, end):
                skipped.append(f"{label}: time off")
                continue
            add(emp, start, end)

    # Phase 2 (coverage only): make sure every shift of every day has someone on it.
    if mode == ScheduleMode.coverage:
        for day in range(7):
            for shift_type in shift_types:
                start, end = windows[(day, shift_type.id)]
                if roster.covered(start, end):
                    continue
                candidates = [
                    e for e in employees
                    if not roster.overlaps(e.id, start, end) and not roster.is_off(e.id, start, end)
                    and not roster.warnings(e.id, start, end)
                ]
                if not candidates:
                    uncovered.append(f"{DAY_NAMES[day]} {shift_type.name}: nobody available (hour limits, time off)")
                    continue
                # Prefer people who like this shift, then whoever has the fewest hours this week.
                best = min(candidates, key=lambda e: (
                    e.effective_shift != shift_type.id, roster.hours(e.id, week_lo, week_hi), e.id))
                add(best, start, end)

    db.flush()  # assign ids so the router can serialise the new shifts
    return created, skipped, uncovered
