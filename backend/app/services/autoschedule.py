"""Automatic weekly scheduling from user preferences.

Shift 1 / shift 2 map to fixed hours (see Settings). Existing shifts are never changed.
Callers own the transaction: this only adds + flushes, the router commits.

Performance: every shift that can matter is loaded in ONE query up front and the overlap, hour-limit and coverage
checks run in memory against per-employee span lists, which grow as shifts are added. (The straightforward version
queried per employee, per day and per candidate, so the query count grew with headcount.) The checks use the same
rules as services/conflicts.py: overlap = hard skip, hour limits = candidate is passed over, coverage = union of
everyone's shifts.
"""
from collections import defaultdict
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..models import Role, Shift, User
from ..schemas import ScheduleMode
from .conflicts import Span, _limit_warnings, _span_hours, _utc, _week_bounds

DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
SHIFT_NAMES = {1: "1st shift", 2: "2nd shift"}


def _window(week_start: datetime, day: int, shift: int) -> tuple[datetime, datetime]:
    a, b = {1: (settings.shift1_start_hour, settings.shift1_end_hour),
            2: (settings.shift2_start_hour, settings.shift2_end_hour)}[shift]
    midnight = (week_start + timedelta(days=day)).replace(hour=0, minute=0, second=0, microsecond=0)
    return (midnight + timedelta(hours=a)).astimezone(UTC), (midnight + timedelta(hours=b)).astimezone(UTC)


class _Roster:
    """The shifts that exist (and those we add) as UTC spans, in memory."""

    def __init__(self, shifts: list[Shift]):
        self.by_employee: dict[int, list[Span]] = defaultdict(list)
        self.everyone: list[Span] = []
        for s in shifts:
            self.add(s.employee_id, _utc(s.start), _utc(s.end))

    def add(self, employee_id: int, start: datetime, end: datetime) -> None:
        self.by_employee[employee_id].append((start, end))
        self.everyone.append((start, end))

    def overlaps(self, employee_id: int, start: datetime, end: datetime) -> bool:
        """Adjacent shifts do not overlap."""
        return any(a < end and b > start for a, b in self.by_employee[employee_id])

    def warnings(self, employee_id: int, start: datetime, end: datetime) -> list[str]:
        return _limit_warnings(self.by_employee[employee_id], start, end)

    def hours(self, employee_id: int, lo: datetime, hi: datetime) -> float:
        return _span_hours(self.by_employee[employee_id], lo, hi)

    def covered(self, start: datetime, end: datetime) -> bool:
        """True if the union of everyone's shifts covers [start, end) with no gap."""
        cur = start
        for a, b in sorted(sp for sp in self.everyone if sp[0] < end and sp[1] > start):
            if a > cur:
                return False
            cur = max(cur, b)
            if cur >= end:
                return True
        return cur >= end


def auto_schedule(db: Session, week_start: datetime, mode: ScheduleMode, manager_id: int):
    employees = db.scalars(
        select(User).where(User.is_active.is_(True), User.role == Role.employee).order_by(User.id)).all()
    created: list[Shift] = []
    skipped: list[str] = []
    uncovered: list[str] = []

    # One query for everything the checks can look at: all shifts in the ISO weeks the 14 windows touch (hour limits
    # are per UTC day/week) plus the visible week itself (the coverage tie-break counts hours in it).
    windows = {(d, n): _window(week_start, d, n) for d in range(7) for n in (1, 2)}
    week_lo = week_start.astimezone(UTC)
    week_hi = (week_start + timedelta(days=7)).astimezone(UTC)
    lo, hi = _week_bounds(min(w[0] for w in windows.values()), max(w[1] for w in windows.values()))
    lo, hi = min(lo, week_lo), max(hi, week_hi)
    roster = _Roster(list(db.scalars(select(Shift).where(Shift.start < hi, Shift.end > lo))))

    def add(emp: User, start: datetime, end: datetime) -> None:
        warnings = roster.warnings(emp.id, start, end)  # before the shift joins the roster, as when saving one
        shift = Shift(employee_id=emp.id, start=start, end=end, position="", created_by=manager_id)
        shift.warnings = warnings  # transient attribute picked up by ShiftOut
        db.add(shift)
        roster.add(emp.id, start, end)  # later overlap/hour/coverage checks see it
        created.append(shift)

    # Phase 1 (both modes): each person's preferred shift on each preferred day.
    for emp in employees:
        if not emp.preferred_shift or not emp.preferred_days:
            skipped.append(f"{emp.name}: no preferences set")
            continue
        for day in sorted(emp.preferred_days):
            start, end = windows[(day, emp.preferred_shift)]
            label = f"{emp.name} {DAY_NAMES[day]} {SHIFT_NAMES[emp.preferred_shift]}"
            if roster.overlaps(emp.id, start, end):
                skipped.append(f"{label}: overlaps an existing shift")
                continue
            add(emp, start, end)

    # Phase 2 (coverage only): make sure every shift of every day has someone on it.
    if mode == ScheduleMode.coverage:
        for day in range(7):
            for shift_no in (1, 2):
                start, end = windows[(day, shift_no)]
                if roster.covered(start, end):
                    continue
                candidates = [
                    e for e in employees
                    if not roster.overlaps(e.id, start, end) and not roster.warnings(e.id, start, end)
                ]
                if not candidates:
                    uncovered.append(f"{DAY_NAMES[day]} {SHIFT_NAMES[shift_no]}: nobody available within hour limits")
                    continue
                # Prefer people who like this shift, then whoever has the fewest hours this week.
                best = min(candidates, key=lambda e: (
                    e.preferred_shift != shift_no, roster.hours(e.id, week_lo, week_hi), e.id))
                add(best, start, end)

    db.flush()  # assign ids so the router can serialise the new shifts
    return created, skipped, uncovered
