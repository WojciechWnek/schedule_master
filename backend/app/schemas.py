import enum
from datetime import UTC, date, datetime
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from .models import Role


def _bcrypt_limit(v: str) -> str:
    # bcrypt only reads the first 72 bytes; refuse longer passwords instead of silently truncating them.
    if len(v.encode()) > 72:
        raise ValueError("password must be at most 72 bytes")
    return v


Password = Annotated[str, Field(min_length=8), AfterValidator(_bcrypt_limit)]


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: EmailStr
    name: str
    role: Role
    is_active: bool
    preferred_shift: int | None = None
    preferred_days: list[int] | None = None
    preferred_location_ids: list[int] | None = None


class UserCreate(BaseModel):
    email: EmailStr
    name: str = Field(min_length=1, max_length=120)
    password: Password
    role: Role = Role.employee


class UserRegister(BaseModel):
    """Public sign-up. No role field: self-registered accounts are always employees."""
    email: EmailStr
    name: str = Field(min_length=1, max_length=120)
    password: Password


class LocationIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("name must not be blank")
        return v


class LocationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str


def _weekdays(v: list[int] | None) -> list[int] | None:
    """Any number of different weekdays; none at all means "not set"."""
    if not v:
        return None
    if len(set(v)) != len(v):
        raise ValueError("days must be different")
    if any(d < 0 or d > 6 for d in v):
        raise ValueError("days must be between 0 (Monday) and 6 (Sunday)")
    return sorted(v)


def _ids(v: list[int] | None) -> list[int] | None:
    """Ids without repeats, in the order given; none at all means "not set"."""
    return list(dict.fromkeys(v)) if v else None


Weekdays = Annotated[list[int] | None, AfterValidator(_weekdays)]
LocationIds = Annotated[list[int] | None, AfterValidator(_ids)]


class DefaultsIn(BaseModel):
    """Manager-set defaults. Each field is optional; null (or an empty list) clears it."""
    shift: int | None = Field(default=None, description="id of a configured shift")
    days: Weekdays = Field(default=None, description="Distinct weekdays, Monday=0 .. Sunday=6")
    location_ids: LocationIds = Field(default=None, description="ids of configured locations")


class DefaultsOut(BaseModel):
    user_id: int
    shift: int | None
    days: list[int] | None
    location_ids: list[int] | None


class EmployeeRow(UserOut):
    """One row of the manager's Employees list: the user plus the manager-only defaults."""
    defaults: DefaultsOut


class EmployeePage(BaseModel):
    items: list[EmployeeRow]
    total: int  # people matching the filters, across all pages
    page: int  # the page returned (the requested one, clamped to the last page)
    pages: int
    page_size: int


class SchedulePage(BaseModel):
    """One page of the schedule's rows (see GET /users/schedule)."""
    items: list[UserOut]
    total: int  # rows across all pages
    page: int  # the page returned (the requested one, clamped to the last page)
    pages: int
    page_size: int


ClockTime = Annotated[str, Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$", description='"HH:MM", 24-hour')]


class ShiftTypeIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    start_time: ClockTime
    end_time: ClockTime

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("name must not be blank")
        return v.strip()

    @model_validator(mode="after")
    def not_empty(self):
        if self.start_time == self.end_time:
            raise ValueError("start and end must differ")
        return self


class ShiftTypeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    start_time: str
    end_time: str


class PreferencesIn(BaseModel):
    shift: int | None = Field(default=None, description="id of a configured shift; none = no preference")
    days: Weekdays = Field(default=None, description="Distinct weekdays, Monday=0 .. Sunday=6")
    location_ids: LocationIds = Field(default=None, description="ids of configured locations")


class UserUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    password: Password | None = None
    role: Role | None = None
    is_active: bool | None = None


class ProfileUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=120)

    @field_validator("name")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("name can't be blank")
        return v


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: Password


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


def _to_utc(v: datetime) -> datetime:
    if v.tzinfo is None:
        raise ValueError("datetime must include a timezone offset")
    return v.astimezone(UTC)


class ShiftIn(BaseModel):
    employee_id: int
    start: datetime
    end: datetime
    position: str = Field(default="", max_length=120)

    _utc = field_validator("start", "end")(_to_utc)

    @model_validator(mode="after")
    def check_order(self):
        if self.end <= self.start:
            raise ValueError("end must be after start")
        return self


class ShiftOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    employee_id: int
    start: datetime
    end: datetime
    position: str
    published: bool = False  # drafts are visible to managers only
    warnings: list[str] = []

    @field_validator("start", "end")
    @classmethod
    def _ensure_utc(cls, v: datetime) -> datetime:
        # SQLite (tests) returns naive datetimes; Postgres returns aware ones.
        return v.replace(tzinfo=UTC) if v.tzinfo is None else v.astimezone(UTC)


class TimeOffIn(BaseModel):
    user_id: int | None = None  # managers may book it for someone else; employees only for themselves
    start_date: date
    end_date: date
    note: str = Field(default="", max_length=120)

    @field_validator("note")
    @classmethod
    def strip_note(cls, v: str) -> str:
        return v.strip()

    @model_validator(mode="after")
    def check_order(self):
        if self.end_date < self.start_date:
            raise ValueError("end date must not be before the start date")
        if (self.end_date - self.start_date).days >= 366:
            raise ValueError("time off may not be longer than a year")
        return self


class TimeOffOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    user_id: int
    start_date: date
    end_date: date
    note: str
    warnings: list[str] = []  # on creation: shifts that are already scheduled in the period


class ScheduleMode(str, enum.Enum):
    preferences = "preferences"  # "Follow preferences": exactly each person's preferred shift and days
    coverage = "coverage"        # "Ensure coverage": preferences, then fill gaps so every shift has someone


class AutoScheduleIn(BaseModel):
    week_start: datetime = Field(description="Monday 00:00 of the week, with a timezone offset")
    mode: ScheduleMode

    @field_validator("week_start")
    @classmethod
    def check_week_start(cls, v: datetime) -> datetime:
        if v.tzinfo is None:
            raise ValueError("week_start must include a timezone offset")
        if v.weekday() != 0:
            raise ValueError("week_start must be a Monday")
        return v


class AutoScheduleOut(BaseModel):
    mode: ScheduleMode
    created: list[ShiftOut]
    skipped: list[str] = Field(default=[], description="Shifts not created, with the reason")
    uncovered: list[str] = Field(default=[], description="Coverage mode: shifts nobody could be found for")


def _monday_with_offset(v: datetime) -> datetime:
    if v.tzinfo is None:
        raise ValueError("must include a timezone offset")
    if v.weekday() != 0:
        raise ValueError("must be a Monday")
    return v


WeekStart = Annotated[datetime, AfterValidator(_monday_with_offset)]


class CopyWeekIn(BaseModel):
    """Copy the shifts that START in one week to another, keeping each shift's wall-clock time (and notes)."""
    from_week_start: WeekStart = Field(description="Monday 00:00 of the source week, with a timezone offset")
    to_week_start: WeekStart = Field(description="Monday 00:00 of the target week, with a timezone offset")

    @model_validator(mode="after")
    def check_different(self):
        if self.from_week_start == self.to_week_start:
            raise ValueError("source and target week must differ")
        return self


class CopyWeekOut(BaseModel):
    created: list[ShiftOut]
    skipped: list[str] = Field(default=[], description="Shifts not copied, with the reason")


class ClearWeekIn(BaseModel):
    week_start: WeekStart = Field(description="Monday 00:00 of the week to clear, with a timezone offset")


class ClearWeekOut(BaseModel):
    deleted: int


class PublishWeekIn(BaseModel):
    week_start: WeekStart = Field(description="Monday 00:00 of the week, with a timezone offset")
    published: bool = Field(default=True, description="false takes the week's shifts back to draft")


class PublishWeekOut(BaseModel):
    changed: int


class AdminUserIn(BaseModel):
    """Everything about an account, as the admin panel saves it. The password is only sent to set a new one."""
    email: EmailStr
    name: str = Field(min_length=1, max_length=120)
    password: Password | None = None
    role: Role = Role.employee
    is_active: bool = True
    preferred_shift: int | None = None
    preferred_days: Weekdays = None
    preferred_location_ids: LocationIds = None
    default_shift: int | None = None
    default_days: Weekdays = None
    default_location_ids: LocationIds = None

    @field_validator("name")
    @classmethod
    def _strip(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("name can't be blank")
        return v.strip()


class AdminShiftIn(ShiftIn):
    published: bool = False
    created_by: int | None = None
