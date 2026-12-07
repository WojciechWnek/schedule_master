from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import current_user, require_manager
from ..models import ShiftType, User
from ..schemas import ShiftTypeIn, ShiftTypeOut

router = APIRouter(prefix="/shift-types", tags=["shift types"])


@router.get("", response_model=list[ShiftTypeOut], dependencies=[Depends(current_user)])
def list_shift_types(db: Session = Depends(get_db)):
    return db.scalars(select(ShiftType).order_by(ShiftType.start_time, ShiftType.id)).all()


def _check_unique(db: Session, name: str, exclude_id: int | None = None) -> None:
    existing = db.scalar(select(ShiftType).where(func.lower(ShiftType.name) == name.lower()))
    if existing and existing.id != exclude_id:
        raise HTTPException(status.HTTP_409_CONFLICT, "A shift with this name already exists")


@router.post("", response_model=ShiftTypeOut, status_code=201, dependencies=[Depends(require_manager)])
def create_shift_type(data: ShiftTypeIn, db: Session = Depends(get_db)):
    _check_unique(db, data.name)
    shift_type = ShiftType(**data.model_dump())
    db.add(shift_type)
    db.commit()
    return shift_type


@router.put("/{shift_type_id}", response_model=ShiftTypeOut, dependencies=[Depends(require_manager)])
def update_shift_type(shift_type_id: int, data: ShiftTypeIn, db: Session = Depends(get_db)):
    shift_type = db.get(ShiftType, shift_type_id)
    if not shift_type:
        raise HTTPException(404, "Shift not found")
    _check_unique(db, data.name, exclude_id=shift_type_id)
    for key, value in data.model_dump().items():
        setattr(shift_type, key, value)
    db.commit()
    return shift_type


@router.delete("/{shift_type_id}", status_code=204, dependencies=[Depends(require_manager)])
def delete_shift_type(shift_type_id: int, db: Session = Depends(get_db)):
    shift_type = db.get(ShiftType, shift_type_id)
    if not shift_type:
        raise HTTPException(404, "Shift not found")
    # Clear it from users explicitly (don't rely on the FKs' ON DELETE SET NULL; SQLite doesn't enforce FKs).
    # Shifts already on the calendar store their own times, so they are not affected.
    db.execute(update(User).where(User.preferred_shift == shift_type_id).values(preferred_shift=None))
    db.execute(update(User).where(User.default_shift == shift_type_id).values(default_shift=None))
    db.delete(shift_type)
    db.commit()
