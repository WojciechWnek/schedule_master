import enum
from datetime import datetime

from sqlalchemy import JSON, DateTime, Enum, ForeignKey, Index, String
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


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(120))
    hashed_password: Mapped[str] = mapped_column(String(255))
    role: Mapped[Role] = mapped_column(Enum(Role, name="role"), default=Role.employee)
    is_active: Mapped[bool] = mapped_column(default=True)
    # Scheduling preferences (null = not set). Shift is 1 (first) or 2 (second);
    # days are 5 distinct weekday numbers, Monday=0 .. Sunday=6.
    preferred_shift: Mapped[int | None] = mapped_column(nullable=True)
    preferred_days: Mapped[list[int] | None] = mapped_column(JSON, nullable=True)
    # Optional; must be one of the manager-configured locations.
    preferred_location_id: Mapped[int | None] = mapped_column(
        ForeignKey("locations.id", ondelete="SET NULL"), nullable=True)


class Shift(Base):
    __tablename__ = "shifts"
    __table_args__ = (Index("ix_shifts_employee_start", "employee_id", "start"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    start: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    end: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    position: Mapped[str] = mapped_column(String(120), default="")
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    employee: Mapped[User] = relationship(foreign_keys=[employee_id])
