"""Plain-text exports of shifts: CSV for spreadsheets and iCalendar (.ics) for calendar apps. Pure functions, no I/O."""
import csv
import io
from datetime import UTC, datetime, tzinfo

from ..models import Shift

Row = tuple[Shift, str]  # (shift, employee name)

# A cell starting with one of these is run as a formula by Excel/Sheets/LibreOffice. Names and positions are
# user-supplied (anyone can sign up), so they are defused by a leading apostrophe rather than trusted.
_FORMULA_STARTS = ("=", "+", "-", "@", "\t", "\r")


def csv_safe(value: str) -> str:
    return "'" + value if value.startswith(_FORMULA_STARTS) else value


def _utc(d: datetime) -> datetime:
    return d.replace(tzinfo=UTC) if d.tzinfo is None else d.astimezone(UTC)


def shifts_csv(rows: list[Row], tz: tzinfo, include_status: bool) -> str:
    """One line per shift, with dates and times in `tz` (the viewer's offset). include_status adds Draft/Published."""
    out = io.StringIO(newline="")
    writer = csv.writer(out, lineterminator="\r\n")
    header = ["Employee", "Start date", "Start time", "End date", "End time", "Hours", "Position"]
    writer.writerow(header + (["Status"] if include_status else []))
    for shift, name in rows:
        start, end = _utc(shift.start).astimezone(tz), _utc(shift.end).astimezone(tz)
        line = [csv_safe(name), f"{start:%Y-%m-%d}", f"{start:%H:%M}", f"{end:%Y-%m-%d}", f"{end:%H:%M}",
                f"{(end - start).total_seconds() / 3600:.2f}", csv_safe(shift.position or "")]
        if include_status:
            line.append("Published" if shift.published else "Draft")
        writer.writerow(line)
    return out.getvalue()


def _escape(text: str) -> str:
    """RFC 5545 TEXT escaping."""
    return (text.replace("\\", "\\\\").replace(";", "\;").replace(",", "\\,")
            .replace("\r\n", "\\n").replace("\n", "\\n").replace("\r", "\\n"))


def fold(line: str) -> str:
    """Fold to at most 75 octets per line (RFC 5545 3.1), never splitting a multi-byte character."""
    if len(line.encode()) <= 75:
        return line
    parts, current, size, limit = [], [], 0, 75
    for ch in line:
        n = len(ch.encode())
        if size + n > limit:
            parts.append("".join(current))
            current, size, limit = [], 0, 74  # continuation lines start with a space, which counts
        current.append(ch)
        size += n
    parts.append("".join(current))
    return "\r\n ".join(parts)


def _stamp(d: datetime) -> str:
    return f"{_utc(d):%Y%m%dT%H%M%SZ}"


def shifts_ics(rows: list[Row], *, for_manager: bool, now: datetime | None = None) -> str:
    """An iCalendar file with one event per shift. UIDs are stable, so re-importing updates instead of duplicating.

    Managers get "Name: position" titles and drafts marked tentative; employees get only their own published shifts.
    """
    stamp = _stamp(now or datetime.now(UTC))
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Schedule Master//Shifts//EN", "CALSCALE:GREGORIAN",
             "X-WR-CALNAME:Schedule Master shifts"]
    for shift, name in rows:
        position = shift.position or ""
        title = (f"{name}: {position}" if position else name) if for_manager else (position or "Shift")
        if for_manager and not shift.published:
            title += " (draft)"
        lines += ["BEGIN:VEVENT", f"UID:shift-{shift.id}@schedule-master", f"DTSTAMP:{stamp}",
                  f"DTSTART:{_stamp(shift.start)}", f"DTEND:{_stamp(shift.end)}", f"SUMMARY:{_escape(title)}",
                  f"STATUS:{'CONFIRMED' if shift.published else 'TENTATIVE'}", "END:VEVENT"]
    lines.append("END:VCALENDAR")
    return "".join(fold(line) + "\r\n" for line in lines)
