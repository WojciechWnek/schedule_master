import enum
from datetime import datetime

from sqlalchemy import JSON, CheckConstraint, DateTime, Enum, ForeignKey, Index, String, true
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


class Role(str, enum.Enum):
    manager = "manager"
    employee = "employee"


class Location(Base):
    """A work location, configured by managers; employees can pick one as a preference."""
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
    # days are 5 distinct weekday numbers, Monday=0 .. Sunday=6.
    preferred_shift: Mapped[int | None] = mapped_column(ForeignKey("shift_types.id", ondelete="SET NULL"), nullable=True)
    preferred_days: Mapped[list[int] | None] = mapped_column(JSON, nullable=True)
    # Optional; must be one of the manager-configured locations.
    preferred_location_id: Mapped[int | None] = mapped_column(
        ForeignKey("locations.id", ondelete="SET NULL"), nullable=True)
    # Defaults a manager sets for this person, used wherever they haven't chosen their own. Manager-only: they are
    # deliberately not part of UserOut, which employees receive about themselves.
    default_shift: Mapped[int | None] = mapped_column(ForeignKey("shift_types.id", ondelete="SET NULL"), nullable=True)
    default_days: Mapped[list[int] | None] = mapped_column(JSON, nullable=True)
    default_location_id: Mapped[int | None] = mapped_column(
        ForeignKey("locations.id", ondelete="SET NULL"), nullable=True)

    @property
    def effective_shift(self) -> int | None:
        return self.preferred_shift or self.default_shift

    @property
    def effective_days(self) -> list[int] | None:
        return self.preferred_days or self.default_days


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
