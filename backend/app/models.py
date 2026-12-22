import enum
from datetime import date, datetime

from sqlalchemy import JSON, CheckConstraint, Date, DateTime, Enum, ForeignKey, Index, String, true
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


class Role(str, enum.Enum):
    """Each role can do everything the one below it can: admin > manager > employee."""
    admin = "admin"  # everything a manager does, plus the admin panel
    manager = "manager"
    employee = "employee"


class Location(Base):
    """A work location, configured by managers; employees can pick any number as a preference."""
    __tablename__ = "locations"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120), unique=True)


class ShiftType(Base):
    """A named shift (e.g. "1st shift", 06:00–14:00), configured by managers. People prefer one; auto-schedule fills them.

    Times are wall-clock "HH:MM" in the scheduling manager's time zone; an end at or before the start is the next day.
    Shifts on the calendar store their own start and end, so editing or deleting a type never changes them.
    """
    __tablename__ = "shift_types"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(60), unique=True)
    start_time: Mapped[str] = mapped_column(String(5))
    end_time: Mapped[str] = mapped_column(String(5))


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(120))
    hashed_password: Mapped[str] = mapped_column(String(255))
    role: Mapped[Role] = mapped_column(Enum(Role, name="role"), default=Role.employee)
    is_active: Mapped[bool] = mapped_column(default=True)
    # Carried in every JWT; bumped when the password changes or is reset, which signs the user out everywhere else.
    token_version: Mapped[int] = mapped_column(default=0, server_default="0")
    # Scheduling preferences (null = not set). Shift is a shift_types id;
    # days are distinct weekday numbers, Monday=0 .. Sunday=6.
    preferred_shift: Mapped[int | None] = mapped_column(ForeignKey("shift_types.id", ondelete="SET NULL"), nullable=True)
    preferred_days: Mapped[list[int] | None] = mapped_column(JSON, nullable=True)
    # Ids of manager-configured locations.
    preferred_location_ids: Mapped[list[int] | None] = mapped_column(JSON, nullable=True)
    # What a manager set for this person. Where present it wins over their own preference; clearing it hands the choice
    # back to them. Manager-only: deliberately not part of UserOut, which employees receive about themselves.
    default_shift: Mapped[int | None] = mapped_column(ForeignKey("shift_types.id", ondelete="SET NULL"), nullable=True)
    default_days: Mapped[list[int] | None] = mapped_column(JSON, nullable=True)
    default_location_ids: Mapped[list[int] | None] = mapped_column(JSON, nullable=True)

    @property
    def is_admin(self) -> bool:
        return self.role == Role.admin

    @property
    def is_manager(self) -> bool:
        """May run the app: true for managers and admins."""
        return self.role in (Role.manager, Role.admin)

    @property
    def effective_shift(self) -> int | None:
        return self.default_shift or self.preferred_shift

    @property
    def effective_days(self) -> list[int] | None:
        return self.default_days or self.preferred_days


class Shift(Base):
    __tablename__ = "shifts"
    # Postgres additionally has an exclusion constraint (ex_shifts_no_overlap: no two shifts of one employee
    # overlap) created in migration 0004; it is not modelled here because SQLite can't create it.
    __table_args__ = (
        Index("ix_shifts_employee_start", "employee_id", "start"),
        Index("ix_shifts_start_end", "start", "end"),  # manager's cross-employee week query
        CheckConstraint('"end" > start', name="ck_shifts_end_after_start"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    start: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    end: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    position: Mapped[str] = mapped_column(String(120), default="")
    # Employees only see published shifts. Shifts that existed when the column was added are published (server
    # default); every shift created afterwards starts as a draft until a manager publishes its week.
    published: Mapped[bool] = mapped_column(default=False, server_default=true())
    created_by: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)

    employee: Mapped[User] = relationship(foreign_keys=[employee_id])


class TimeOff(Base):
    """Days someone can't work (leave, an appointment): whole calendar days, both ends included. Auto-schedule skips
    them and a shift on one of them gets a warning; nothing blocks a manager from scheduling it anyway."""
    __tablename__ = "time_off"
    __table_args__ = (
        Index("ix_time_off_user_start", "user_id", "start_date"),
        CheckConstraint("end_date >= start_date", name="ck_time_off_end_not_before_start"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)
    note: Mapped[str] = mapped_column(String(120), default="")


class AdminLog(Base):
    """One change made through the admin panel. No foreign keys: it outlives what it mentions."""
    __tablename__ = "admin_log"

    id: Mapped[int] = mapped_column(primary_key=True)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    actor_id: Mapped[int]
    actor_name: Mapped[str] = mapped_column(String(120))
    action: Mapped[str] = mapped_column(String(20))  # add, change, delete, or a bulk action's name
    model: Mapped[str] = mapped_column(String(30))
    object_id: Mapped[int]
    object_label: Mapped[str] = mapped_column(String(255))
    changes: Mapped[list[dict]] = mapped_column(JSON)  # [{field, before, after}]; a note has only its field
