"""The admin panel's models. Each Resource says which fields it has (the panel draws its lists and forms from that) and
how a row is read, saved and deleted. The rules the database enforces (unique names, no overlapping shifts, end after
start) still hold; nothing here commits."""
from dataclasses import asdict, dataclass
from datetime import UTC, date, datetime, time, timedelta

from fastapi import HTTPException
from pydantic import BaseModel, ValidationError
from sqlalchemy import String, cast, func, or_, select
from sqlalchemy.orm import Session, aliased

from ..models import Location, Role, Shift, ShiftType, User
from ..schemas import AdminShiftIn, AdminUserIn, LocationIn, ShiftTypeIn
from ..security import hash_password
from . import cleanup
from .conflicts import find_overlap


@dataclass
class Field:
    name: str
    label: str
    # text, email, password, bool, choice, time, datetime, days, ref (one id of `ref`), refs (several)
    kind: str = "text"
    required: bool = False
    in_list: bool = True
    sortable: bool = False
    filterable: bool = False
    ref: str | None = None
    choices: list[str] | None = None
    max_length: int | None = None
    group: str | None = None  # heading in the form
    default: str | bool | None = None  # what a new row starts with (a datetime: the time of day)
    edit_only: bool = False  # filled in by the server on a new row

    def meta(self) -> dict:
        return asdict(self)


def _like(column, q: str):
    escaped = q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return cast(column, String).ilike(f"%{escaped}%", escape="\\")


def _utc(d: datetime) -> str:
    return (d.replace(tzinfo=UTC) if d.tzinfo is None else d.astimezone(UTC)).isoformat()


def parse(schema: type[BaseModel], data: dict, fields: list[Field]) -> BaseModel:
    """Validate, naming fields as the form does."""
    labels = {f.name: f.label for f in fields}
    try:
        return schema.model_validate(data)
    except ValidationError as e:
        errors = []
        for err in e.errors():
            label = labels.get(str(err["loc"][0])) if err["loc"] else None
            msg = err["msg"].removeprefix("Value error, ")
            errors.append({"loc": err["loc"], "msg": f"{label}: {msg}" if label else msg})
        raise HTTPException(422, errors) from None


@dataclass
class Action:
    """Something done to several chosen rows at once."""
    name: str
    label: str
    destructive: bool = False


DELETE = Action("delete", "Delete", destructive=True)


class Resource:
    actions: list[Action] = [DELETE]
    name: str
    label: str
    label_plural: str
    model: type
    fields: list[Field]

    def meta(self, db: Session) -> dict:
        return {"name": self.name, "label": self.label, "label_plural": self.label_plural,
                "count": db.scalar(select(func.count()).select_from(self.model)),
                "fields": [f.meta() for f in self.fields], "actions": [asdict(a) for a in self.actions]}

    def label_of(self, db: Session, obj) -> str:
        return obj.name

    def values(self, obj) -> dict:
        out = {}
        for f in self.fields:
            if f.kind == "password":
                continue
            v = getattr(obj, f.name)
            out[f.name] = _utc(v) if f.kind == "datetime" else v
        return out

    def row(self, db: Session, obj, names: dict[str, dict[int, str]]) -> dict:
        refs = {}
        for f in self.fields:
            if f.ref:
                v = getattr(obj, f.name)
                ids = v if f.kind == "refs" else [v]
                refs[f.name] = [names[f.ref].get(i, f"#{i}") for i in ids or [] if i is not None]
        return {"id": obj.id, "label": self.label_of(db, obj), "values": self.values(obj), "refs": refs}

    # --- listing ---
    def search(self, stmt, q: str):
        return stmt.where(_like(self.model.name, q))

    def order(self, stmt, name: str, descending: bool):
        column = getattr(self.model, name)
        return stmt.order_by(column.desc() if descending else column.asc())

    default_sort = "name"

    def filter(self, stmt, field: Field, raw: str):
        column = getattr(self.model, field.name)
        if field.kind == "bool":
            if raw not in ("true", "false"):
                raise HTTPException(422, f"{field.name} must be true or false")
            return stmt.where(column.is_(raw == "true"))
        if field.kind == "choice":
            if raw not in field.choices:
                raise HTTPException(422, f"Unknown {field.name}")
            return stmt.where(column == Role(raw))
        if field.kind == "ref":
            if raw == "none":
                return stmt.where(column.is_(None))
            if not raw.isdigit():
                raise HTTPException(422, f"{field.name} must be an id")
            return stmt.where(column == int(raw))
        raise HTTPException(422, f"Can't filter by {field.name}")

    # --- changing ---
    def save(self, db: Session, obj, data: dict, actor: User):
        raise NotImplementedError

    def related(self, db: Session, obj) -> list[str]:
        """What else deleting `obj` would do, in words."""
        return []

    def delete(self, db: Session, obj, actor: User) -> None:
        db.delete(obj)

    def act(self, db: Session, action: str, obj, actor: User) -> None:
        """One row's part of a bulk action."""
        if action != DELETE.name:
            raise NotImplementedError
        self.delete(db, obj, actor)


class Users(Resource):
    name, label, label_plural, model = "users", "User", "Users", User
    fields = [
        Field("name", "Name", required=True, sortable=True, max_length=120),
        Field("email", "Email", "email", required=True, sortable=True, max_length=255),
        Field("password", "Password", "password", in_list=False),
        Field("role", "Role", "choice", required=True, sortable=True, filterable=True, choices=[r.value for r in Role],
              default=Role.employee.value),
        Field("is_active", "Active", "bool", sortable=True, filterable=True, default=True),
        Field("preferred_shift", "Preferred shift", "ref", in_list=False, ref="shift_types", group="Their preferences"),
        Field("preferred_days", "Preferred days", "days", in_list=False, group="Their preferences"),
        Field("preferred_location_ids", "Preferred locations", "refs", in_list=False, ref="locations", group="Their preferences"),
        Field("default_shift", "Set shift", "ref", in_list=False, ref="shift_types", group="Set by a manager"),
        Field("default_days", "Set days", "days", in_list=False, group="Set by a manager"),
        Field("default_location_ids", "Set locations", "refs", in_list=False, ref="locations", group="Set by a manager"),
    ]

    actions = [Action("activate", "Activate"), Action("deactivate", "Deactivate"), Action("sign_out", "Sign out everywhere"), DELETE]

    def act(self, db, action, obj, actor):
        if action == "activate":
            obj.is_active = True
        elif action == "deactivate":
            if obj.id == actor.id:
                raise HTTPException(400, "You cannot deactivate yourself")
            obj.is_active = False
        elif action == "sign_out":
            if obj.id == actor.id:
                raise HTTPException(400, "Use Sign out to end your own session")
            obj.token_version += 1
        else:
            super().act(db, action, obj, actor)

    def search(self, stmt, q):
        return stmt.where(or_(_like(User.name, q), _like(User.email, q)))

    def save(self, db, obj, data, actor):
        d: AdminUserIn = parse(AdminUserIn, data, self.fields)
        email = d.email.lower()
        if other := db.scalar(select(User).where(User.email == email)):
            if obj is None or other.id != obj.id:
                raise HTTPException(409, "Email already registered")
        if obj is not None and obj.id == actor.id:
            if d.role != Role.admin or not d.is_active:
                raise HTTPException(400, "You cannot change your own role or deactivate yourself")
            if d.password:
                raise HTTPException(400, "Change your own password on the Account page")
        if obj is None and not d.password:
            raise HTTPException(422, [{"loc": ["password"], "msg": "Password: Field required"}])
        if any(i is not None and not db.get(ShiftType, i) for i in (d.preferred_shift, d.default_shift)):
            raise HTTPException(422, "Unknown shift")
        places = {*(d.preferred_location_ids or []), *(d.default_location_ids or [])}
        if places and db.scalar(select(func.count()).select_from(Location).where(Location.id.in_(places))) != len(places):
            raise HTTPException(422, "Unknown location")

        if obj is None:
            obj = User(hashed_password="")
            db.add(obj)
        if d.password:
            if obj.id is not None:
                obj.token_version += 1  # a reset signs the user out everywhere
            obj.hashed_password = hash_password(d.password)
        for key, value in d.model_dump(exclude={"password", "email"}).items():
            setattr(obj, key, value)
        obj.email = email
        # as everywhere else, a manager choice equal to the person's own is not stored, so it keeps following theirs
        if obj.default_shift == obj.preferred_shift:
            obj.default_shift = None
        if obj.default_days == obj.preferred_days:
            obj.default_days = None
        if set(obj.default_location_ids or []) == set(obj.preferred_location_ids or []):
            obj.default_location_ids = None
        return obj

    def related(self, db, obj):
        count = db.scalar(select(func.count()).select_from(Shift).where(Shift.employee_id == obj.id))
        return [f"Also deletes {count} of their shifts"] if count else []

    def delete(self, db, obj, actor):
        if obj.id == actor.id:
            raise HTTPException(400, "You cannot delete yourself")
        cleanup.delete_user(db, obj)


class Shifts(Resource):
    name, label, label_plural, model = "shifts", "Shift", "Shifts", Shift
    default_sort = "-start"
    fields = [
        Field("employee_id", "Employee", "ref", required=True, sortable=True, filterable=True, ref="users"),
        Field("start", "Start", "datetime", required=True, sortable=True, default="09:00"),
        Field("end", "End", "datetime", required=True, sortable=True, default="17:00"),
        Field("position", "Position or note", max_length=120, sortable=True),
        Field("published", "Published", "bool", sortable=True, filterable=True),
        Field("created_by", "Created by", "ref", in_list=False, ref="users", filterable=True, edit_only=True),
    ]

    actions = [Action("publish", "Publish"), Action("unpublish", "Unpublish"), DELETE]

    def act(self, db, action, obj, actor):
        if action in ("publish", "unpublish"):
            obj.published = action == "publish"
        else:
            super().act(db, action, obj, actor)

    def label_of(self, db, obj):
        who = db.get(User, obj.employee_id)
        # no time in it: the server doesn't know the viewer's zone, and the list and form show it in theirs
        return f"#{obj.id} ({who.name if who else '?'})"

    def search(self, stmt, q):
        matching = select(User.id).where(_like(User.name, q))
        clauses = [Shift.employee_id.in_(matching), _like(Shift.position, q)]
        number = q.strip().lstrip("#")  # the id shown in the shift dialog, with or without the #
        if number.isascii() and number.isdigit() and len(number) <= 9:
            clauses.append(Shift.id == int(number))
        return stmt.where(or_(*clauses))

    def order(self, stmt, name, descending):
        if name != "employee_id":
            return super().order(stmt, name, descending)
        employee = aliased(User)
        column = employee.name.desc() if descending else employee.name.asc()
        return stmt.join(employee, employee.id == Shift.employee_id).order_by(column, Shift.start)

    def between(self, stmt, first: date | None, last: date | None, offset_minutes: int):
        """Shifts starting on the days first..last, as the viewer counts days (offset = minutes east of UTC)."""
        def midnight(d: date) -> datetime:
            return datetime.combine(d, time(), UTC) - timedelta(minutes=offset_minutes)
        if first:
            stmt = stmt.where(Shift.start >= midnight(first))
        if last:
            stmt = stmt.where(Shift.start < midnight(last + timedelta(days=1)))
        return stmt

    def save(self, db, obj, data, actor):
        d: AdminShiftIn = parse(AdminShiftIn, data, self.fields)
        if not db.get(User, d.employee_id):
            raise HTTPException(422, "Unknown employee")
        if d.created_by is not None and not db.get(User, d.created_by):
            raise HTTPException(422, "Unknown creator")
        if other := find_overlap(db, d.employee_id, d.start, d.end, exclude_id=obj.id if obj else None):
            raise HTTPException(409, f"Overlaps shift {self.label_of(db, other)}")
        if obj is None:
            obj = Shift(created_by=actor.id)
            db.add(obj)
        for key, value in d.model_dump().items():
            if key != "created_by" or "created_by" in data:
                setattr(obj, key, value)
        return obj


class ShiftTypes(Resource):
    name, label, label_plural, model = "shift_types", "Shift type", "Shift types", ShiftType
    default_sort = "start_time"
    fields = [
        Field("name", "Name", required=True, sortable=True, max_length=60),
        Field("start_time", "Start", "time", required=True, sortable=True, default="09:00"),
        Field("end_time", "End", "time", required=True, sortable=True, default="17:00"),
    ]

    def save(self, db, obj, data, actor):
        d: ShiftTypeIn = parse(ShiftTypeIn, data, self.fields)
        other = db.scalar(select(ShiftType).where(func.lower(ShiftType.name) == d.name.lower()))
        if other and (obj is None or other.id != obj.id):
            raise HTTPException(409, "A shift with this name already exists")
        if obj is None:
            obj = ShiftType()
            db.add(obj)
        for key, value in d.model_dump().items():
            setattr(obj, key, value)
        return obj

    def related(self, db, obj):
        count = db.scalar(select(func.count()).select_from(User).where(
            or_(User.preferred_shift == obj.id, User.default_shift == obj.id)))
        return [f"Cleared as the shift of {count} people"] if count else []

    def delete(self, db, obj, actor):
        cleanup.delete_shift_type(db, obj)


class Locations(Resource):
    name, label, label_plural, model = "locations", "Location", "Locations", Location
    fields = [Field("name", "Name", required=True, sortable=True, max_length=120)]

    def save(self, db, obj, data, actor):
        d: LocationIn = parse(LocationIn, data, self.fields)
        other = db.scalar(select(Location).where(func.lower(Location.name) == d.name.lower()))
        if other and (obj is None or other.id != obj.id):
            raise HTTPException(409, "Location already exists")
        if obj is None:
            obj = Location()
            db.add(obj)
        obj.name = d.name
        return obj

    def related(self, db, obj):
        count = sum(obj.id in (u.preferred_location_ids or []) + (u.default_location_ids or []) for u in db.scalars(select(User)))
        return [f"Removed from {count} people"] if count else []

    def delete(self, db, obj, actor):
        cleanup.delete_location(db, obj)


RESOURCES: dict[str, Resource] = {r.name: r for r in (Users(), Shifts(), ShiftTypes(), Locations())}
