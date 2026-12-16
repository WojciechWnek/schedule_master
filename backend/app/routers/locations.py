from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import current_user, require_manager
from ..models import Location, User
from ..schemas import LocationIn, LocationOut

router = APIRouter(prefix="/locations", tags=["locations"])


@router.get("", response_model=list[LocationOut], dependencies=[Depends(current_user)])
def list_locations(limit: int = Query(500, ge=1, le=500), offset: int = Query(0, ge=0), db: Session = Depends(get_db)):
    return db.scalars(select(Location).order_by(Location.name, Location.id).limit(limit).offset(offset)).all()


def _check_unique(db: Session, name: str, exclude_id: int | None = None) -> None:
    q = select(Location).where(func.lower(Location.name) == name.lower())
    existing = db.scalar(q)
    if existing and existing.id != exclude_id:
        raise HTTPException(status.HTTP_409_CONFLICT, "Location already exists")


@router.post("", response_model=LocationOut, status_code=201, dependencies=[Depends(require_manager)])
def create_location(data: LocationIn, db: Session = Depends(get_db)):
    _check_unique(db, data.name)
    loc = Location(name=data.name)
    db.add(loc)
    db.commit()
    return loc


@router.put("/{location_id}", response_model=LocationOut, dependencies=[Depends(require_manager)])
def rename_location(location_id: int, data: LocationIn, db: Session = Depends(get_db)):
    loc = db.get(Location, location_id)
    if not loc:
        raise HTTPException(404, "Location not found")
    _check_unique(db, data.name, exclude_id=location_id)
    loc.name = data.name
    db.commit()
    return loc


@router.delete("/{location_id}", status_code=204, dependencies=[Depends(require_manager)])
def delete_location(location_id: int, db: Session = Depends(get_db)):
    loc = db.get(Location, location_id)
    if not loc:
        raise HTTPException(404, "Location not found")
    # Take it off everyone's lists; being inside JSON, no foreign key can do that.
    for user in db.scalars(select(User)):
        for column in ("preferred_location_ids", "default_location_ids"):
            ids = getattr(user, column)
            if ids and location_id in ids:
                setattr(user, column, [i for i in ids if i != location_id] or None)
    db.delete(loc)
    db.commit()
