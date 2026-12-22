"""Time off as sets of days, and the warnings it gives a shift.

Days are calendar days, and a shift is on every UTC day it touches, the same way the daily hour limit counts days
(services/conflicts.py).
"""
from collections import defaultdict
from datetime import UTC, date, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import TimeOff

DaysOff = dict[int, set[date]]  # user id -> days


def _utc(d: datetime) -> datetime:
    return d.replace(tzinfo=UTC) if d.tzinfo is None else d.astimezone(UTC)


def shift_days(start: datetime, end: datetime) -> list[date]:
    """Every UTC day the shift [start, end) touches."""
    first, last = _utc(start).date(), (_utc(end) - timedelta(microseconds=1)).date()
    return [first + timedelta(days=i) for i in range((last - first).days + 1)]


def days_off(db: Session, user_ids: set[int], lo: datetime, hi: datetime) -> DaysOff:
    """The days off of these people that fall on the days [lo, hi) touches."""
    if not user_ids:
        return {}
    first, last = _utc(lo).date(), (_utc(hi) - timedelta(microseconds=1)).date()
    out: DaysOff = defaultdict(set)
    for row in db.scalars(select(TimeOff).where(
            TimeOff.user_id.in_(user_ids), TimeOff.start_date <= last, TimeOff.end_date >= first)):
        day = max(row.start_date, first)
        while day <= min(row.end_date, last):
            out[row.user_id].add(day)
            day += timedelta(days=1)
    return out


def off_warnings(off: DaysOff, user_id: int, start: datetime, end: datetime) -> list[str]:
    hit = [d for d in shift_days(start, end) if d in off.get(user_id, ())]
    return [f"Time off on {', '.join(f'{d:%a} {d.day} {d:%b}' for d in hit)}"] if hit else []


def shift_off_warnings(db: Session, user_id: int, start: datetime, end: datetime) -> list[str]:
    return off_warnings(days_off(db, {user_id}, start, end), user_id, start, end)
