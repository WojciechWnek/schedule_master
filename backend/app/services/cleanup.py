"""What has to go along with a deleted row. Done here rather than by ON DELETE rules: SQLite doesn't enforce foreign
keys, and the location lists are JSON, which no key can cover. Callers commit."""
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from ..models import Location, Shift, ShiftType, TimeOff, User


def delete_user(db: Session, user: User) -> None:
    db.execute(delete(Shift).where(Shift.employee_id == user.id))
    db.execute(delete(TimeOff).where(TimeOff.user_id == user.id))
    db.execute(update(Shift).where(Shift.created_by == user.id).values(created_by=None))
    db.delete(user)


def delete_shift_type(db: Session, shift_type: ShiftType) -> None:
    # Shifts already on the calendar store their own times, so they are not affected.
    db.execute(update(User).where(User.preferred_shift == shift_type.id).values(preferred_shift=None))
    db.execute(update(User).where(User.default_shift == shift_type.id).values(default_shift=None))
    db.delete(shift_type)


def delete_location(db: Session, location: Location) -> None:
    for user in db.scalars(select(User)):
        for column in ("preferred_location_ids", "default_location_ids"):
            ids = getattr(user, column)
            if ids and location.id in ids:
                setattr(user, column, [i for i in ids if i != location.id] or None)
    db.delete(location)
