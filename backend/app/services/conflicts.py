from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..models import Shift


def find_overlap(db: Session, employee_id: int, start: datetime, end: datetime, exclude_id: int | None = None) -> Shift | None:
    """Return a shift of this employee that overlaps [start, end). Adjacent shifts do not overlap."""
    stmt = select(Shift).where(Shift.employee_id == employee_id, Shift.start < end, Shift.end > start)
    if exclude_id is not None:
        stmt = stmt.where(Shift.id != exclude_id)
    return db.scalars(stmt.limit(1)).first()


def _aware(d: datetime) -> datetime:
    return d.replace(tzinfo=timezone.utc) if d.tzinfo is None else d


def _hours_in_window(db: Session, employee_id: int, lo: datetime, hi: datetime, exclude_id: int | None) -> float:
    stmt = select(Shift).where(Shift.employee_id == employee_id, Shift.start < hi, Shift.end > lo)
    if exclude_id is not None:
        stmt = stmt.where(Shift.id != exclude_id)
    total = 0.0
    for s in db.scalars(stmt):
        a, b = max(_aware(s.start), lo), min(_aware(s.end), hi)
        total += max((b - a).total_seconds(), 0) / 3600
    return total


def hour_warnings(db: Session, employee_id: int, start: datetime, end: datetime, exclude_id: int | None = None) -> list[str]:
    """Soft limits: warn (not block) when daily/weekly hours (UTC) are exceeded."""
    warnings: list[str] = []
    new_hours = (end - start).total_seconds() / 3600
    day = start.astimezone(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    day_total = _hours_in_window(db, employee_id, day, day + timedelta(days=1), exclude_id) + min(new_hours, 24)
    if day_total > settings.max_daily_hours:
        warnings.append(f"Daily hours would be {day_total:.1f}h (limit {settings.max_daily_hours:g}h)")
    week = day - timedelta(days=day.weekday())
    week_total = _hours_in_window(db, employee_id, week, week + timedelta(days=7), exclude_id) + new_hours
    if week_total > settings.max_weekly_hours:
        warnings.append(f"Weekly hours would be {week_total:.1f}h (limit {settings.max_weekly_hours:g}h)")
    return warnings
