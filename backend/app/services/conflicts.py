from collections import defaultdict
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..models import Shift
from .timeoff import DaysOff, days_off, off_warnings


def find_overlap(db: Session, employee_id: int, start: datetime, end: datetime, exclude_id: int | None = None) -> Shift | None:
    """Return a shift of this employee that overlaps [start, end). Adjacent shifts do not overlap."""
    stmt = select(Shift).where(Shift.employee_id == employee_id, Shift.start < end, Shift.end > start)
    if exclude_id is not None:
        stmt = stmt.where(Shift.id != exclude_id)
    return db.scalars(stmt.limit(1)).first()


def _aware(d: datetime) -> datetime:
    return d.replace(tzinfo=UTC) if d.tzinfo is None else d


def _hours_in_window(db: Session, employee_id: int, lo: datetime, hi: datetime, exclude_id: int | None) -> float:
    stmt = select(Shift).where(Shift.employee_id == employee_id, Shift.start < hi, Shift.end > lo)
    if exclude_id is not None:
        stmt = stmt.where(Shift.id != exclude_id)
    total = 0.0
    for s in db.scalars(stmt):
        a, b = max(_aware(s.start), lo), min(_aware(s.end), hi)
        total += max((b - a).total_seconds(), 0) / 3600
    return total


Span = tuple[datetime, datetime]
_DAY, _WEEK = timedelta(days=1), timedelta(days=7)


def _utc(d: datetime) -> datetime:
    return _aware(d).astimezone(UTC)


def _span_hours(spans: list[Span], lo: datetime, hi: datetime) -> float:
    return sum(max((min(b, hi) - max(a, lo)).total_seconds(), 0) for a, b in spans) / 3600


def _midnight(d: datetime) -> datetime:
    return d.replace(hour=0, minute=0, second=0, microsecond=0)


def _week_floor(start: datetime) -> datetime:
    day = _midnight(start)
    return day - timedelta(days=day.weekday())


def _periods(start: datetime, end: datetime, first: datetime, step: timedelta):
    """Yield the [lo, hi) calendar windows (UTC day or ISO week) that [start, end) touches."""
    lo = first
    while lo < end:
        yield lo, lo + step
        lo += step


def _limit_warnings(others: list[Span], start: datetime, end: datetime) -> list[str]:
    """Soft limits: warn (not block) when UTC-day / ISO-week hours would be exceeded.

    `others` are the employee's other shifts (UTC-aware). Every day/week the new shift touches is
    checked, with both the new and the existing shifts clipped to that window.
    """
    start, end = _utc(start), _utc(end)
    new = [(start, end)]
    warnings: list[str] = []
    day_total = max(_span_hours(others, lo, hi) + _span_hours(new, lo, hi)
                    for lo, hi in _periods(start, end, _midnight(start), _DAY))
    if day_total > settings.max_daily_hours:
        warnings.append(f"Daily hours would be {day_total:.1f}h (limit {settings.max_daily_hours:g}h)")
    week_total = max(_span_hours(others, lo, hi) + _span_hours(new, lo, hi)
                     for lo, hi in _periods(start, end, _week_floor(start), _WEEK))
    if week_total > settings.max_weekly_hours:
        warnings.append(f"Weekly hours would be {week_total:.1f}h (limit {settings.max_weekly_hours:g}h)")
    return warnings


def _load_spans(db: Session, employee_ids: set[int], lo: datetime, hi: datetime, published_only: bool = False) -> list[Shift]:
    stmt = select(Shift).where(Shift.employee_id.in_(employee_ids), Shift.start < hi, Shift.end > lo)
    if published_only:
        stmt = stmt.where(Shift.published.is_(True))
    return list(db.scalars(stmt))


def _week_bounds(start: datetime, end: datetime) -> tuple[datetime, datetime]:
    start, end = _utc(start), _utc(end)
    lo = _week_floor(start)
    return lo, list(_periods(start, end, lo, _WEEK))[-1][1]


def hour_warnings(db: Session, employee_id: int, start: datetime, end: datetime, exclude_id: int | None = None) -> list[str]:
    """Warnings (hour limits, time off) for a shift that is about to be saved."""
    lo, hi = _week_bounds(start, end)
    others = [(_utc(s.start), _utc(s.end)) for s in _load_spans(db, {employee_id}, lo, hi) if s.id != exclude_id]
    return _limit_warnings(others, start, end) + off_warnings(days_off(db, {employee_id}, start, end), employee_id, start, end)


def warnings_for_shifts(db: Session, shifts: list[Shift], published_only: bool = False) -> dict[int, list[str]]:
    """Hour-limit warnings for saved shifts (shift id -> warnings), using one query for all of them.

    published_only: ignore draft shifts, so a viewer who can't see drafts can't learn about them from the totals.
    """
    if not shifts:
        return {}
    bounds = [_week_bounds(s.start, s.end) for s in shifts]
    by_emp: dict[int, list[Shift]] = {}
    for s in _load_spans(db, {s.employee_id for s in shifts}, min(b[0] for b in bounds), max(b[1] for b in bounds), published_only):
        by_emp.setdefault(s.employee_id, []).append(s)
    off = days_off(db, {s.employee_id for s in shifts}, min(_utc(s.start) for s in shifts), max(_utc(s.end) for s in shifts))
    return {
        s.id: _limit_warnings(
            [(_utc(o.start), _utc(o.end)) for o in by_emp.get(s.employee_id, []) if o.id != s.id], s.start, s.end)
        + off_warnings(off, s.employee_id, s.start, s.end)
        for s in shifts
    }


class Roster:
    """The shifts that exist (and those we add) as UTC spans, in memory."""

    def __init__(self, shifts: list[Shift], off: DaysOff | None = None):
        self.off: DaysOff = off or {}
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
        return _limit_warnings(self.by_employee[employee_id], start, end) + off_warnings(self.off, employee_id, start, end)

    def is_off(self, employee_id: int, start: datetime, end: datetime) -> bool:
        return bool(off_warnings(self.off, employee_id, start, end))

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
