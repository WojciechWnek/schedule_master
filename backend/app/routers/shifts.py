from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..deps import current_user, require_manager
from ..models import Shift, User
from ..schemas import (
    AutoScheduleIn,
    AutoScheduleOut,
    ClearWeekIn,
    ClearWeekOut,
    CopyWeekIn,
    CopyWeekOut,
    PublishWeekIn,
    PublishWeekOut,
    ShiftIn,
    ShiftOut,
)
from ..services.autoschedule import auto_schedule
from ..services.conflicts import Roster, _week_bounds, find_overlap, hour_warnings, warnings_for_shifts
from ..services.export import shifts_csv, shifts_ics
from ..services.timeoff import days_off

router = APIRouter(prefix="/shifts", tags=["shifts"])


def _conflict(other: Shift) -> HTTPException:
    return HTTPException(
        409,
        detail={
            "message": "Shift overlaps an existing shift for this employee",
            "conflicting_shift": ShiftOut.model_validate(other).model_dump(mode="json"),
        },
    )


def _commit(db: Session, employee_id: int, start: datetime, end: datetime, exclude_id: int | None = None) -> None:
    """Commit, turning a database-level overlap rejection (a concurrent request won the race) into a 409."""
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        if other := find_overlap(db, employee_id, start, end, exclude_id=exclude_id):
            raise _conflict(other) from None
        raise


def _as_utc(d: datetime) -> datetime:
    return d.replace(tzinfo=UTC) if d.tzinfo is None else d.astimezone(UTC)


def _check_employee(db: Session, employee_id: int) -> None:
    emp = db.get(User, employee_id)
    if not emp or not emp.is_active:
        raise HTTPException(422, "Employee not found or inactive")


def _visible_shifts(db: Session, user: User, from_: datetime, to: datetime, employee_id: int | None) -> list[Shift]:
    """The shifts `user` may see that overlap [from_, to): managers see everything (drafts included), employees only
    their own published shifts. Shared by the list endpoint and the exports so they can never disagree."""
    if from_.tzinfo is None or to.tzinfo is None:
        raise HTTPException(422, "from/to must include a timezone offset")
    if to - from_ > timedelta(days=settings.max_shift_query_days):
        raise HTTPException(422, f"from/to window may not exceed {settings.max_shift_query_days} days")
    stmt = select(Shift).where(Shift.start < to, Shift.end > from_).order_by(Shift.start, Shift.id)
    if not user.is_manager:
        # employees see only their own shifts, and only once the manager has published them
        stmt = stmt.where(Shift.employee_id == user.id, Shift.published.is_(True))
    elif employee_id is not None:
        stmt = stmt.where(Shift.employee_id == employee_id)
    return list(db.scalars(stmt))


def _export_rows(db: Session, shifts: list[Shift]) -> list[tuple[Shift, str]]:
    names = {u.id: u.name for u in db.scalars(select(User).where(User.id.in_({s.employee_id for s in shifts})))}
    return [(s, names.get(s.employee_id, "")) for s in shifts]


def _download(body: str, media_type: str, filename: str) -> Response:
    # Personal schedule data: don't let browsers or proxies keep a copy.
    return Response(body, media_type=media_type, headers={
        "Content-Disposition": f'attachment; filename="{filename}"', "Cache-Control": "no-store"})


@router.get("", response_model=list[ShiftOut])
def list_shifts(
    from_: datetime = Query(alias="from"),
    to: datetime = Query(),
    employee_id: int | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    shifts = _visible_shifts(db, user, from_, to, employee_id)
    warnings = warnings_for_shifts(db, shifts, published_only=not user.is_manager)
    outs = []
    for sh in shifts:
        out = ShiftOut.model_validate(sh)
        out.warnings = warnings[sh.id]
        outs.append(out)
    return outs


@router.get("/export.csv")
def export_csv(
    from_: datetime = Query(alias="from"),
    to: datetime = Query(),
    employee_id: int | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    """The same shifts the grid shows for this range, as CSV, with times in the offset of `from`."""
    shifts = _visible_shifts(db, user, from_, to, employee_id)
    body = shifts_csv(_export_rows(db, shifts), from_.tzinfo, include_status=user.is_manager)
    # the BOM makes Excel read the file as UTF-8, so accented names survive
    return _download("\ufeff" + body, "text/csv; charset=utf-8", f"schedule-{from_:%Y-%m-%d}.csv")


@router.get("/export.ics")
def export_ics(
    from_: datetime = Query(alias="from"),
    to: datetime = Query(),
    employee_id: int | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    """The same shifts as an iCalendar file to import into a calendar app (events use UTC, so they land at the right time)."""
    shifts = _visible_shifts(db, user, from_, to, employee_id)
    body = shifts_ics(_export_rows(db, shifts), for_manager=user.is_manager)
    return _download(body, "text/calendar; charset=utf-8", f"schedule-{from_:%Y-%m-%d}.ics")


@router.post("", response_model=ShiftOut, status_code=201)
def create_shift(data: ShiftIn, db: Session = Depends(get_db), me: User = Depends(require_manager)):
    _check_employee(db, data.employee_id)
    if other := find_overlap(db, data.employee_id, data.start, data.end):
        raise _conflict(other)
    warnings = hour_warnings(db, data.employee_id, data.start, data.end)
    shift = Shift(**data.model_dump(), created_by=me.id)
    db.add(shift)
    _commit(db, data.employee_id, data.start, data.end)
    out = ShiftOut.model_validate(shift)
    out.warnings = warnings
    return out


@router.post("/auto-schedule", response_model=AutoScheduleOut)
def auto_schedule_week(data: AutoScheduleIn, db: Session = Depends(get_db), me: User = Depends(require_manager)):
    created, skipped, uncovered = auto_schedule(db, data.week_start, data.mode, me.id)
    try:
        db.commit()
    except IntegrityError:  # a concurrent request booked one of these slots first; nothing was saved
        db.rollback()
        raise HTTPException(409, "Schedule changed while auto-scheduling; please retry") from None
    outs = []
    for sh in created:
        o = ShiftOut.model_validate(sh)
        o.warnings = getattr(sh, "warnings", [])
        outs.append(o)
    return AutoScheduleOut(mode=data.mode, created=outs, skipped=skipped, uncovered=uncovered)


@router.post("/copy-week", response_model=CopyWeekOut)
def copy_week(data: CopyWeekIn, db: Session = Depends(get_db), me: User = Depends(require_manager)):
    """Copy every shift that starts in the source week to the target week (same weekday and wall-clock time).

    Nothing existing is changed: a copy that would overlap one of that employee's shifts, or whose employee is
    inactive, is skipped and reported. Hour limits are soft, so copies over a limit are created with warnings.
    """
    src_lo = data.from_week_start.astimezone(UTC)
    src_hi = (data.from_week_start + timedelta(days=7)).astimezone(UTC)
    # Offsets are fixed per request, so when the two weeks sit either side of a DST change their offsets differ and
    # this difference is 167/169 h, which is exactly what keeps the local wall-clock time the same.
    delta = data.to_week_start - data.from_week_start
    source = db.scalars(select(Shift).where(Shift.start >= src_lo, Shift.start < src_hi).order_by(Shift.start, Shift.id)).all()
    if not source:
        return CopyWeekOut(created=[])

    people = {u.id: u for u in db.scalars(select(User).where(User.id.in_({s.employee_id for s in source})))}
    moved = [(s, _as_utc(s.start) + delta, _as_utc(s.end) + delta) for s in source]
    lo, hi = _week_bounds(min(m[1] for m in moved), max(m[2] for m in moved))
    roster = Roster(list(db.scalars(select(Shift).where(Shift.start < hi, Shift.end > lo))),
                    days_off(db, {m[0].employee_id for m in moved}, lo, hi))

    tz = data.to_week_start.tzinfo
    created: list[Shift] = []
    skipped: list[str] = []
    for s, start, end in moved:
        who = people[s.employee_id]
        label = f"{who.name} {start.astimezone(tz):%a %H:%M}–{end.astimezone(tz):%H:%M}"
        if not who.is_active:
            skipped.append(f"{label}: employee is inactive")
        elif roster.overlaps(s.employee_id, start, end):
            skipped.append(f"{label}: overlaps an existing shift")
        else:
            copy = Shift(employee_id=s.employee_id, start=start, end=end, position=s.position, created_by=me.id)
            copy.warnings = roster.warnings(s.employee_id, start, end)  # transient, read by ShiftOut below
            db.add(copy)
            roster.add(s.employee_id, start, end)
            created.append(copy)
    try:
        db.commit()
    except IntegrityError:  # a concurrent request booked one of these slots first; nothing was saved
        db.rollback()
        raise HTTPException(409, "Schedule changed while copying; please retry") from None
    outs = []
    for sh in created:
        o = ShiftOut.model_validate(sh)
        o.warnings = getattr(sh, "warnings", [])
        outs.append(o)
    return CopyWeekOut(created=outs, skipped=skipped)


@router.post("/clear-week", response_model=ClearWeekOut)
def clear_week(data: ClearWeekIn, db: Session = Depends(get_db), me: User = Depends(require_manager)):
    """Delete every shift that STARTS in the given week (a shift running in from the week before is kept)."""
    lo = data.week_start.astimezone(UTC)
    hi = (data.week_start + timedelta(days=7)).astimezone(UTC)
    deleted = db.execute(delete(Shift).where(Shift.start >= lo, Shift.start < hi)).rowcount
    db.commit()
    return ClearWeekOut(deleted=deleted)


@router.post("/publish-week", response_model=PublishWeekOut)
def publish_week(data: PublishWeekIn, db: Session = Depends(get_db), me: User = Depends(require_manager)):
    """Publish (or, with published=false, take back to draft) every shift that STARTS in the given week.

    New shifts are drafts until their week is published; editing a shift that is already published leaves it published.
    """
    lo = data.week_start.astimezone(UTC)
    hi = (data.week_start + timedelta(days=7)).astimezone(UTC)
    changed = db.execute(
        update(Shift).where(Shift.start >= lo, Shift.start < hi, Shift.published != data.published).values(published=data.published)
    ).rowcount
    db.commit()
    return PublishWeekOut(changed=changed)


@router.put("/{shift_id}", response_model=ShiftOut, dependencies=[Depends(require_manager)])
def update_shift(shift_id: int, data: ShiftIn, db: Session = Depends(get_db)):
    shift = db.get(Shift, shift_id)
    if not shift:
        raise HTTPException(404, "Shift not found")
    _check_employee(db, data.employee_id)
    if other := find_overlap(db, data.employee_id, data.start, data.end, exclude_id=shift_id):
        raise _conflict(other)
    warnings = hour_warnings(db, data.employee_id, data.start, data.end, exclude_id=shift_id)
    for k, v in data.model_dump().items():
        setattr(shift, k, v)
    _commit(db, data.employee_id, data.start, data.end, exclude_id=shift_id)
    out = ShiftOut.model_validate(shift)
    out.warnings = warnings
    return out


@router.delete("/{shift_id}", status_code=204, dependencies=[Depends(require_manager)])
def delete_shift(shift_id: int, db: Session = Depends(get_db)):
    shift = db.get(Shift, shift_id)
    if not shift:
        raise HTTPException(404, "Shift not found")
    db.delete(shift)
    db.commit()
