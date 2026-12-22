from datetime import UTC, date, datetime, time, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import current_user
from ..models import Shift, TimeOff, User
from ..schemas import TimeOffIn, TimeOffOut

router = APIRouter(prefix="/time-off", tags=["time off"])


@router.get("", response_model=list[TimeOffOut])
def list_time_off(
    from_: date | None = Query(default=None, alias="from"),
    to: date | None = None,
    user_id: int | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    """Time off that touches the days from..to (either may be left out). Managers see everyone's, or one person's with
    `user_id`; employees only their own, whatever they ask for."""
    stmt = select(TimeOff).order_by(TimeOff.start_date, TimeOff.id).limit(1000)
    if not user.is_manager:
        stmt = stmt.where(TimeOff.user_id == user.id)
    elif user_id is not None:
        stmt = stmt.where(TimeOff.user_id == user_id)
    if from_ is not None:
        stmt = stmt.where(TimeOff.end_date >= from_)
    if to is not None:
        stmt = stmt.where(TimeOff.start_date <= to)
    return list(db.scalars(stmt))


@router.post("", response_model=TimeOffOut, status_code=201)
def add_time_off(data: TimeOffIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    target = data.user_id if data.user_id is not None else user.id
    if target != user.id and not user.is_manager:
        raise HTTPException(403, "You can only book your own time off")
    person = db.get(User, target)
    if not person or not person.is_active:
        raise HTTPException(422, "Employee not found or inactive")
    if db.scalar(select(TimeOff.id).where(
            TimeOff.user_id == target, TimeOff.start_date <= data.end_date, TimeOff.end_date >= data.start_date).limit(1)):
        raise HTTPException(409, "Some of these days are already time off")
    row = TimeOff(user_id=target, start_date=data.start_date, end_date=data.end_date, note=data.note)
    db.add(row)
    db.commit()
    out = TimeOffOut.model_validate(row)
    lo = datetime.combine(data.start_date, time.min, tzinfo=UTC)
    hi = datetime.combine(data.end_date + timedelta(days=1), time.min, tzinfo=UTC)
    shifts = select(func.count()).select_from(Shift).where(Shift.employee_id == target, Shift.start < hi, Shift.end > lo)
    if not user.is_manager:
        shifts = shifts.where(Shift.published.is_(True))  # drafts are not theirs to see
    if n := db.scalar(shifts):
        out.warnings = [f"{n} shift{'s are' if n != 1 else ' is'} already scheduled in this period"]
    return out


@router.delete("/{time_off_id}", status_code=204)
def delete_time_off(time_off_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    row = db.get(TimeOff, time_off_id)
    if not row or (row.user_id != user.id and not user.is_manager):
        raise HTTPException(404, "Time off not found")  # not 403: it isn't theirs to know it exists
    db.delete(row)
    db.commit()
