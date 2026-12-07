from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import current_user, require_manager
from ..models import Location, Role, Shift, ShiftType, User
from ..schemas import DefaultsIn, DefaultsOut, PreferencesIn, UserCreate, UserOut, UserUpdate
from ..security import hash_password

router = APIRouter(prefix="/users", tags=["users"])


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


@router.post("", response_model=UserOut, status_code=201, dependencies=[Depends(require_manager)])
def create_user(data: UserCreate, db: Session = Depends(get_db)):
    email = data.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already registered")
    user = User(email=email, name=data.name, hashed_password=hash_password(data.password), role=data.role)
    db.add(user)
    db.commit()
    return user


def _check_choices(db: Session, shift: int | None, location_id: int | None) -> None:
    if shift is not None and not db.get(ShiftType, shift):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Unknown shift")
    if location_id is not None and not db.get(Location, location_id):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Unknown location")


def _defaults(user: User) -> DefaultsOut:
    return DefaultsOut(user_id=user.id, shift=user.default_shift, days=user.default_days, location_id=user.default_location_id)


@router.get("/defaults", response_model=list[DefaultsOut], dependencies=[Depends(require_manager)])
def list_defaults(db: Session = Depends(get_db)):
    return [_defaults(u) for u in db.scalars(select(User).order_by(User.id))]


@router.put("/{user_id}/defaults", response_model=DefaultsOut, dependencies=[Depends(require_manager)])
def set_defaults(user_id: int, data: DefaultsIn, db: Session = Depends(get_db)):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(404, "User not found")
    _check_choices(db, data.shift, data.location_id)
    user.default_shift = data.shift
    user.default_days = data.days
    user.default_location_id = data.location_id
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
    _check_choices(db, data.shift, data.location_id)
    user.preferred_location_id = data.location_id
    user.preferred_shift = data.shift
    user.preferred_days = data.days
    db.commit()
    return user


@router.patch("/{user_id}", response_model=UserOut)
def update_user(user_id: int, data: UserUpdate, db: Session = Depends(get_db), me: User = Depends(require_manager)):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(404, "User not found")
    if user.id == me.id and (data.role == Role.employee or data.is_active is False):
        raise HTTPException(400, "You cannot demote or deactivate yourself")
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
    # Remove their shifts and clear authorship explicitly (don't rely on the FKs' ON DELETE rules;
    # SQLite doesn't enforce FKs, which would leave orphaned shifts in a local run).
    db.execute(delete(Shift).where(Shift.employee_id == user_id))
    db.execute(update(Shift).where(Shift.created_by == user_id).values(created_by=None))
    db.delete(user)
    db.commit()
