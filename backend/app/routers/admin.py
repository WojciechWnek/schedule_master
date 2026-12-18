"""The admin panel's API: the same list / read / create / update / delete over every model, for admins only."""
from datetime import UTC, date

from fastapi import APIRouter, Body, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import require_admin
from ..models import AdminLog, Location, ShiftType, User
from ..services import audit
from ..services.admin import DELETE, RESOURCES, Resource, Shifts
from .users import LIMIT_QUERY, _paginate

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_admin)])


def resource(name: str) -> Resource:
    if name not in RESOURCES:
        raise HTTPException(404, "Unknown model")
    return RESOURCES[name]


def _get(db: Session, res: Resource, object_id: int):
    obj = db.get(res.model, object_id)
    if not obj:
        raise HTTPException(404, f"{res.label} not found")
    return obj


def _names(db: Session) -> dict[str, dict[int, str]]:
    """id -> name of everything a field can point at."""
    return {name: dict(db.execute(select(model.id, model.name)).all())
            for name, model in (("users", User), ("shift_types", ShiftType), ("locations", Location))}


def _commit(db: Session, save=None) -> None:
    """Commit (or run `save`, for a flush), turning a lost race for a unique value or time slot into a 409."""
    try:
        (save or db.commit)()
    except IntegrityError:  # a concurrent change took the name, email or time slot first
        db.rollback()
        raise HTTPException(409, "This conflicts with a change made a moment ago; reload and try again") from None


@router.get("")
def models(db: Session = Depends(get_db)):
    """Every model with its fields and row count."""
    return [r.meta(db) for r in RESOURCES.values()]


@router.get("/choices")
def choices(db: Session = Depends(get_db)):
    """The options of every reference field."""
    return {name: [{"id": i, "label": label} for i, label in sorted(rows.items(), key=lambda r: (r[1].lower(), r[0]))]
            for name, rows in _names(db).items()}


@router.get("/log")
def history(model: str = "", page: int = Query(1, ge=1), limit: str = LIMIT_QUERY, db: Session = Depends(get_db)):
    """What was done in the panel, newest first."""
    where = [AdminLog.model == model] if model else []
    total = db.scalar(select(func.count()).select_from(AdminLog).where(*where)) or 0
    page, pages, page_size, offset = _paginate(total, page, limit)
    entries = db.scalars(select(AdminLog).where(*where).order_by(AdminLog.id.desc()).limit(page_size).offset(offset))
    items = [{"id": e.id, "at": e.at.replace(tzinfo=e.at.tzinfo or UTC).isoformat(), "actor": e.actor_name, "action": e.action,
              "model": e.model, "object_id": e.object_id, "label": e.object_label, "changes": e.changes} for e in entries]
    return {"items": items, "total": total, "page": page, "pages": pages, "page_size": page_size}


@router.get("/{name}")
def list_rows(
    name: str,
    request: Request,
    q: str = "",
    sort: str = "",
    page: int = Query(1, ge=1),
    limit: str = LIMIT_QUERY,
    start_from: date | None = Query(None, alias="from"),
    start_to: date | None = Query(None, alias="to"),
    tz: int = Query(0, ge=-840, le=840, description="the viewer's minutes east of UTC, for from/to"),
    db: Session = Depends(get_db),
):
    """Rows of a model: searched (`q`), filtered (any filterable field as a parameter), sorted (`sort=name` or
    `-name`) and paged here."""
    res = resource(name)
    stmt = select(res.model)
    if q.strip():
        stmt = res.search(stmt, q.strip())
    for field in res.fields:
        if field.filterable and field.name in request.query_params:
            stmt = res.filter(stmt, field, request.query_params[field.name])
    if isinstance(res, Shifts):
        stmt = res.between(stmt, start_from, start_to, tz)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    page, pages, page_size, offset = _paginate(total, page, limit)

    sort = sort or res.default_sort
    column, descending = sort.lstrip("-"), sort.startswith("-")
    if column != "id" and not any(f.name == column and f.sortable for f in res.fields):
        raise HTTPException(422, f"Can't sort by {column}")
    stmt = res.order(stmt, column, descending).order_by(res.model.id)
    names = _names(db)
    items = [res.row(db, obj, names) for obj in db.scalars(stmt.limit(page_size).offset(offset))]
    return {"items": items, "total": total, "page": page, "pages": pages, "page_size": page_size}


class BulkIn(BaseModel):
    action: str
    ids: list[int] = Field(min_length=1, max_length=1000)


@router.post("/{name}/bulk")
def bulk(name: str, data: BulkIn, db: Session = Depends(get_db), me: User = Depends(require_admin)):
    """One action on several rows, all or none: a row that refuses it (or is gone) leaves every row as it was."""
    res = resource(name)
    if data.action not in [a.name for a in res.actions]:
        raise HTTPException(422, "Unknown action")
    ids = list(dict.fromkeys(data.ids))
    for object_id in ids:
        obj = _get(db, res, object_id)
        label = res.label_of(db, obj)
        if data.action == DELETE.name:
            notes, before, after = res.related(db, obj), None, None
        else:
            notes, before = [], audit.snapshot(db, res, obj)
        res.act(db, data.action, obj, me)
        if data.action != DELETE.name:
            after = audit.snapshot(db, res, obj)
        audit.record(db, me, data.action, res, object_id, label, before, after, notes)
        _commit(db, db.flush)  # the session doesn't flush by itself, and later rows must see this one's change
    _commit(db)
    return {"changed": len(ids)}


@router.get("/{name}/{object_id}")
def read_row(name: str, object_id: int, db: Session = Depends(get_db)):
    res = resource(name)
    obj = _get(db, res, object_id)
    return {**res.row(db, obj, _names(db)), "related": res.related(db, obj)}


def _save(db: Session, res: Resource, obj, data: dict, actor: User):
    """Create (`obj` None) or update a row and write it in the history."""
    before = None if obj is None else audit.snapshot(db, res, obj)
    obj = res.save(db, obj, data, actor)
    _commit(db, db.flush)  # a new row needs its id
    notes = ["Password changed"] if before and data.get("password") else []
    audit.record(db, actor, "change" if before else "add", res, obj.id, res.label_of(db, obj), before, audit.snapshot(db, res, obj), notes)
    _commit(db)
    return res.row(db, obj, _names(db))


@router.post("/{name}", status_code=201)
def create_row(name: str, data: dict = Body(), db: Session = Depends(get_db), me: User = Depends(require_admin)):
    return _save(db, resource(name), None, data, me)


@router.put("/{name}/{object_id}")
def update_row(name: str, object_id: int, data: dict = Body(), db: Session = Depends(get_db), me: User = Depends(require_admin)):
    """Replace a row's fields; anything left out takes its default, except a password, which stays."""
    res = resource(name)
    return _save(db, res, _get(db, res, object_id), data, me)


@router.delete("/{name}/{object_id}", status_code=204)
def delete_row(name: str, object_id: int, db: Session = Depends(get_db), me: User = Depends(require_admin)):
    res = resource(name)
    obj = _get(db, res, object_id)
    label, notes = res.label_of(db, obj), res.related(db, obj)
    res.delete(db, obj, me)
    audit.record(db, me, DELETE.name, res, object_id, label, notes=notes)
    _commit(db)
