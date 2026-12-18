import math
from datetime import UTC, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import and_, case, delete, func, or_, select, update
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..deps import current_user, require_manager
from ..models import Location, Role, Shift, ShiftType, User
from ..schemas import DefaultsIn, DefaultsOut, EmployeePage, EmployeeRow, PreferencesIn, SchedulePage, UserCreate, UserOut, UserUpdate
from ..security import hash_password

router = APIRouter(prefix="/users", tags=["users"])


# Page length of the two paged lists: a number up to 100, or "all" for everyone on one page.
LIMIT_QUERY = Query("10", pattern=r"^(all|100|[1-9]\d?)$", description='Rows per page: 1-100, or "all"')


def _paginate(total: int, page: int, limit: str) -> tuple[int, int, int, int]:
    """(page, pages, page_size, offset) for a list of `total` rows; a page past the end is clamped to the last one."""
    size = max(1, total) if limit == "all" else int(limit)
    pages = max(1, math.ceil(total / size))
    page = min(page, pages)
    return page, pages, size, (page - 1) * size


@router.get("", response_model=list[UserOut])
def list_users(
    limit: int = Query(500, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    # Employees only see themselves; managers see everyone.
    if user.role == Role.manager:
        return db.scalars(select(User).order_by(User.name, User.id).limit(limit).offset(offset)).all()
    return [user]


# The filters both paged lists take.
Q_QUERY = Query("", max_length=120, description="Matches name or email, ignoring case")
SHIFT_QUERY = Query(None, description='A shift type id, or "none" for people with no shift')
DAYS_QUERY = Query(None, description="Weekday names (mon..sun), comma-separated; matches people whose days include all of them")
LOCATION_QUERY = Query(None, description='A location id, or "none" for people with no location')


def _filters(db: Session, q: str, shift: str | None, days: str | None, location: str | None) -> list:
    """SQL conditions on User for the list filters.

    Shift, days and location are matched against what auto-schedule uses: what a manager set, otherwise the person's own
    preference. Days and locations live in JSON columns, so they are matched in Python (only ids and those lists are loaded).
    A location filter matches anyone who has it among their locations.
    """
    wanted_location = _parse_choice(location, "location")
    wanted_shift = _parse_choice(shift, "shift")
    wanted_days = _parse_days(days)
    where = []
    needle = q.strip()
    if needle:
        like = "%" + needle.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        where.append(or_(User.name.ilike(like, escape="\\"), User.email.ilike(like, escape="\\")))
    effective_shift = func.coalesce(User.default_shift, User.preferred_shift)
    if wanted_shift == "none":
        where.append(effective_shift.is_(None))
    elif wanted_shift is not None:
        where.append(effective_shift == wanted_shift)
    if wanted_days or wanted_location is not None:
        columns = (User.id, User.preferred_days, User.default_days, User.preferred_location_ids, User.default_location_ids)
        ids = []
        for r in db.execute(select(*columns).where(*where)):
            person_days = set(r.default_days or r.preferred_days or [])
            places = r.default_location_ids or r.preferred_location_ids or []
            if wanted_location == "none" and places:
                continue
            if isinstance(wanted_location, int) and wanted_location not in places:
                continue
            if wanted_days <= person_days:
                ids.append(r.id)
        where.append(User.id.in_(ids))
    return where


@router.get("/schedule", response_model=SchedulePage)
def schedule_rows(
    from_: datetime = Query(..., alias="from", description="Start of the week (with a UTC offset)"),
    to: datetime = Query(..., description="End of the week (with a UTC offset)"),
    order: Literal["name", "days", "shifts", "hours"] = Query(
        "days", description='"days" (by first day worked), "name", "shifts" (most first) or "hours" (most first)'),
    page: int = Query(1, ge=1),
    limit: str = LIMIT_QUERY,
    q: str = Q_QUERY,
    shift: str | None = SHIFT_QUERY,
    days: str | None = DAYS_QUERY,
    location: str | None = LOCATION_QUERY,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    """The rows of the schedule grid for the week from..to, ordered and paged here.

    Rows are the active people, plus anyone inactive who still has a shift in the window. Employees only ever get
    themselves, and the filters (the same as GET /users/search) don't apply to them: otherwise they could probe for their
    manager-only defaults. Orders (ties always by name, then id; people with nothing in the window come last):
    days = by the first day they work, then by when that first shift starts; name; shifts / hours = most first, counting only
    the part of each shift inside the window. A shift that began before `from` counts from `from`.
    """
    if from_.tzinfo is None or to.tzinfo is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "from/to must include a timezone offset")
    if to - from_ > timedelta(days=settings.max_shift_query_days):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, f"from/to window may not exceed {settings.max_shift_query_days} days")
    if user.role != Role.manager:
        return SchedulePage(items=[UserOut.model_validate(user)], total=1, page=1, pages=1, page_size=_paginate(1, 1, limit)[2])

    works = select(Shift.employee_id).where(Shift.start < to, Shift.end > from_)
    where = and_(or_(User.is_active.is_(True), User.id.in_(works)), *_filters(db, q, shift, days, location))
    total = db.scalar(select(func.count()).select_from(User).where(where)) or 0
    page, pages, page_size, offset = _paginate(total, page, limit)

    if order == "name":
        users = db.scalars(select(User).where(where).order_by(User.name, User.id).limit(page_size).offset(offset)).all()
    elif order == "days":
        first = (
            select(Shift.employee_id.label("employee_id"),
                   func.min(case((Shift.start > from_, Shift.start), else_=from_)).label("first_start"))
            .where(Shift.start < to, Shift.end > from_)
            .group_by(Shift.employee_id)
            .subquery()
        )
        users = db.scalars(
            select(User).outerjoin(first, first.c.employee_id == User.id).where(where)
            .order_by(first.c.first_start.is_(None), first.c.first_start, User.name, User.id)  # nobody-scheduled last
            .limit(page_size).offset(offset)
        ).all()
    else:
        users = _busiest_first(db, order, from_, to, where)[offset:offset + page_size]
    return SchedulePage(items=[UserOut.model_validate(u) for u in users], total=total, page=page, pages=pages, page_size=page_size)


def _utc(d: datetime) -> datetime:
    return d.replace(tzinfo=UTC) if d.tzinfo is None else d.astimezone(UTC)


def _busiest_first(db: Session, order: str, from_: datetime, to: datetime, where) -> list[User]:
    """Everyone matching `where`, most shifts (or most hours inside the window) first, ties by name. Totals are summed in Python because
    interval arithmetic isn't portable between Postgres and SQLite; the window is capped, so the row count is small."""
    lo, hi = _utc(from_), _utc(to)
    count: dict[int, int] = {}
    hours: dict[int, float] = {}
    for employee_id, start, end in db.execute(select(Shift.employee_id, Shift.start, Shift.end).where(Shift.start < to, Shift.end > from_)):
        count[employee_id] = count.get(employee_id, 0) + 1
        hours[employee_id] = hours.get(employee_id, 0.0) + (min(_utc(end), hi) - max(_utc(start), lo)).total_seconds() / 3600
    metric = count if order == "shifts" else hours
    return sorted(db.scalars(select(User).where(where)).all(), key=lambda u: (-metric.get(u.id, 0), u.name, u.id))


def _parse_choice(value: str | None, name: str) -> int | str | None:
    """A filter that is an id, "none" (nothing set) or absent."""
    if value is None or value == "":
        return None
    if value == "none":
        return "none"
    if value.isdecimal():
        return int(value)
    raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, f'{name} must be an id or "none"')


DAY_ABBREVIATIONS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]  # position = weekday number, Monday=0


def _parse_days(value: str | None) -> set[int]:
    if not value:
        return set()
    parts = [p.strip().lower() for p in value.split(",")]
    if not all(p in DAY_ABBREVIATIONS for p in parts):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "days must be comma-separated weekday names: mon,tue,wed,thu,fri,sat,sun")
    return {DAY_ABBREVIATIONS.index(p) for p in parts}


@router.get("/search", response_model=EmployeePage, dependencies=[Depends(require_manager)])
def search_users(
    q: str = Q_QUERY,
    shift: str | None = SHIFT_QUERY,
    days: str | None = DAYS_QUERY,
    location: str | None = LOCATION_QUERY,
    page: int = Query(1, ge=1),
    limit: str = LIMIT_QUERY,
    db: Session = Depends(get_db),
):
    """The manager's Employees list, filtered and paged here rather than in the browser."""
    where = _filters(db, q, shift, days, location)
    total = db.scalar(select(func.count()).select_from(User).where(*where)) or 0
    page, pages, page_size, offset = _paginate(total, page, limit)
    users = db.scalars(select(User).where(*where).order_by(User.name, User.id).limit(page_size).offset(offset)).all()
    items = [EmployeeRow(**UserOut.model_validate(u).model_dump(), defaults=_defaults(u)) for u in users]
    return EmployeePage(items=items, total=total, page=page, pages=pages, page_size=page_size)


@router.post("", response_model=UserOut, status_code=201, dependencies=[Depends(require_manager)])
def create_user(data: UserCreate, db: Session = Depends(get_db)):
    email = data.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already registered")
    user = User(email=email, name=data.name, hashed_password=hash_password(data.password), role=data.role)
    db.add(user)
    db.commit()
    return user


def _check_choices(db: Session, shift: int | None, location_ids: list[int] | None) -> None:
    if shift is not None and not db.get(ShiftType, shift):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Unknown shift")
    if location_ids and db.scalar(select(func.count()).select_from(Location).where(Location.id.in_(location_ids))) != len(location_ids):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Unknown location")


def _defaults(user: User) -> DefaultsOut:
    return DefaultsOut(user_id=user.id, shift=user.default_shift, days=user.default_days, location_ids=user.default_location_ids)


@router.get("/defaults", response_model=list[DefaultsOut], dependencies=[Depends(require_manager)])
def list_defaults(db: Session = Depends(get_db)):
    return [_defaults(u) for u in db.scalars(select(User).order_by(User.id))]


@router.put("/{user_id}/defaults", response_model=DefaultsOut, dependencies=[Depends(require_manager)])
def set_defaults(user_id: int, data: DefaultsIn, db: Session = Depends(get_db)):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(404, "User not found")
    _check_choices(db, data.shift, data.location_ids)
    # Only real differences are stored, so anything matching the person's own choice keeps following it.
    user.default_shift = None if data.shift == user.preferred_shift else data.shift
    user.default_days = None if data.days == user.preferred_days else data.days
    same_places = set(data.location_ids or []) == set(user.preferred_location_ids or [])
    user.default_location_ids = None if same_places else data.location_ids
    db.commit()
    return _defaults(user)


@router.put("/{user_id}/preferences", response_model=UserOut)
def set_preferences(user_id: int, data: PreferencesIn, db: Session = Depends(get_db), me: User = Depends(current_user)):
    # Employees may edit only their own preferences; managers may edit anyone's.
    if me.role != Role.manager and me.id != user_id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You can only edit your own preferences")
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(404, "User not found")
    _check_choices(db, data.shift, data.location_ids)
    user.preferred_location_ids = data.location_ids
    user.preferred_shift = data.shift
    user.preferred_days = data.days
    db.commit()
    return user


def _protect_admin(user: User, me: User) -> None:
    """Resetting, deactivating or deleting an admin would let a manager take their place."""
    if user.is_admin and not me.is_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only an admin can change an admin's account")


@router.patch("/{user_id}", response_model=UserOut)
def update_user(user_id: int, data: UserUpdate, db: Session = Depends(get_db), me: User = Depends(require_manager)):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(404, "User not found")
    if user.id == me.id and (data.role == Role.employee or data.is_active is False):
        raise HTTPException(400, "You cannot demote or deactivate yourself")
    _protect_admin(user, me)
    if user.is_admin and data.role == Role.employee:
        raise HTTPException(400, "Remove admin access in the admin panel before changing this role")
    if data.name is not None:
        user.name = data.name
    if data.password is not None:
        user.hashed_password = hash_password(data.password)
        user.token_version += 1  # a reset signs the user out everywhere
    if data.role is not None:
        user.role = data.role
    if data.is_active is not None:
        user.is_active = data.is_active
    db.commit()
    return user


@router.delete("/{user_id}", status_code=204)
def delete_user(user_id: int, db: Session = Depends(get_db), me: User = Depends(require_manager)):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(404, "User not found")
    if user.id == me.id:
        raise HTTPException(400, "You cannot delete yourself")
    _protect_admin(user, me)
    # Remove their shifts and clear authorship explicitly (don't rely on the FKs' ON DELETE rules;
    # SQLite doesn't enforce FKs, which would leave orphaned shifts in a local run).
    db.execute(delete(Shift).where(Shift.employee_id == user_id))
    db.execute(update(Shift).where(Shift.created_by == user_id).values(created_by=None))
    db.delete(user)
    db.commit()
