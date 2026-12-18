"""The admin panel's history. Rows are only ever added: the panel has no way to edit or remove them."""
from datetime import UTC, datetime

from sqlalchemy.orm import Session

from ..models import AdminLog, Location, ShiftType, User

_REFERENCED = {"users": User, "shift_types": ShiftType, "locations": Location}
_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


def _words(db: Session, field, value) -> str:
    if value in (None, "", []):
        return "—"
    if field.ref:
        ids = value if field.kind == "refs" else [value]
        return ", ".join(getattr(db.get(_REFERENCED[field.ref], i), "name", f"#{i}") for i in ids)
    if field.kind == "bool":
        return "Yes" if value else "No"
    if field.kind == "days":
        return ", ".join(_DAYS[d] for d in value)
    if field.kind == "datetime":
        value = value if value.tzinfo is None else value.astimezone(UTC)  # SQLite returns naive UTC
        return f"{value:%Y-%m-%d %H:%M} UTC"
    return str(getattr(value, "value", value))  # enums


def snapshot(db: Session, resource, obj) -> dict[str, str]:
    """A row in words, by field label. Passwords never appear."""
    return {f.label: _words(db, f, getattr(obj, f.name)) for f in resource.fields if f.kind != "password"}


def record(db: Session, actor: User, action: str, resource, object_id: int, label: str,
           before: dict[str, str] | None = None, after: dict[str, str] | None = None, notes: list[str] = ()) -> None:
    changes = [{"field": name, "before": (before or {}).get(name), "after": value}
               for name, value in (after or {}).items() if (before or {}).get(name) != value and (before or value != "—")]
    changes += [{"field": note, "before": None, "after": None} for note in notes]
    db.add(AdminLog(at=datetime.now(UTC), actor_id=actor.id, actor_name=actor.name, action=action, model=resource.name,
                    object_id=object_id, object_label=label[:255], changes=changes))
