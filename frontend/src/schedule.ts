import type { RowOrder, Shift, ShiftInput, TimeOff } from "./api";
import { EmployeeFilters, filterParams, Limit, NO_FILTERS } from "./employees";
import { addDays, startOfWeek, toDateParam } from "./dates";

/** The part of a shift that falls on one calendar day (a night shift yields one segment per day it touches). */
export interface Segment {
  shift: Shift;
  dayIndex: number;
  start: Date; // clipped to the day
  end: Date;
  fromPrev: boolean; // the shift began on an earlier day
  toNext: boolean; // the shift continues past this day
}

/** The grid cells (employee x day, as segmentKey) that are time off, with the note if there is one. `days` are the local midnights of the week. */
export function timeOffByCell(entries: TimeOff[], days: Date[]): Map<string, string> {
  const cells = new Map<string, string>();
  const names = days.map(toDateParam);
  for (const t of entries) {
    names.forEach((day, dayIndex) => {
      if (day >= t.start_date && day <= t.end_date) cells.set(segmentKey(t.user_id, dayIndex), t.note);
    });
  }
  return cells;
}

export const segmentKey = (employeeId: number, dayIndex: number) => `${employeeId}|${dayIndex}`;

/** Group shifts into grid cells (employee x day). `days` are the local midnights of the visible week. */
export function segmentsByCell(shifts: Shift[], days: Date[]): Map<string, Segment[]> {
  const cells = new Map<string, Segment[]>();
  for (const shift of shifts) {
    const a = new Date(shift.start);
    const b = new Date(shift.end);
    days.forEach((day, dayIndex) => {
      const dayEnd = addDays(day, 1);
      if (a < dayEnd && b > day) {
        const key = segmentKey(shift.employee_id, dayIndex);
        const seg: Segment = {
          shift,
          dayIndex,
          start: a > day ? a : day,
          end: b < dayEnd ? b : dayEnd,
          fromPrev: a < day,
          toNext: b > dayEnd,
        };
        const list = cells.get(key);
        if (list) list.push(seg); else cells.set(key, [seg]);
      }
    });
  }
  return cells;
}

/** Hours per employee that fall inside the visible week (a shift running past Sunday only counts up to midnight). */
export function hoursInWeek(shifts: Shift[], days: Date[]): Map<number, number> {
  const from = +days[0];
  const to = +addDays(days[days.length - 1], 1);
  const hours = new Map<number, number>();
  for (const s of shifts) {
    const ms = Math.min(+new Date(s.end), to) - Math.max(+new Date(s.start), from);
    if (ms > 0) hours.set(s.employee_id, (hours.get(s.employee_id) ?? 0) + ms / 3_600_000);
  }
  return hours;
}

/**
 * Each employee's hour-limit warnings for the week beginning `weekStart`, for showing once beside their hours. The server
 * attaches them to every shift they concern, so repeats are dropped and daily ones are labelled with the shift's weekday.
 */
export function weekWarnings(shifts: Shift[], weekStart: Date): Map<number, string[]> {
  const weekEnd = addDays(weekStart, 7);
  const found = new Map<number, Set<string>>();
  const inWeek = shifts
    .map((s) => ({ ...s, at: new Date(s.start) }))
    .filter((s) => s.at >= weekStart && s.at < weekEnd) // a shift from last week carries last week's totals
    .sort((a, b) => +a.at - +b.at);
  for (const s of inWeek) {
    for (const w of s.warnings) {
      const text = w.startsWith("Daily") ? `${s.at.toLocaleDateString("en-GB", { weekday: "short" })}: ${w}` : w;
      found.set(s.employee_id, (found.get(s.employee_id) ?? new Set<string>()).add(text));
    }
  }
  // the week total first, then the days in order
  return new Map([...found].map(([id, set]) => [id, [...set].sort((a, b) => Number(b.startsWith("Weekly")) - Number(a.startsWith("Weekly")))]));
}

/**
 * A shift moved by `dayDelta` calendar days to `employeeId`, as an update request body. Start and end keep their
 * wall-clock times, so a 09:00–17:00 shift stays 09:00–17:00 when it is moved across a DST change.
 */
export function movedShift(shift: Shift, employeeId: number, dayDelta: number): ShiftInput {
  return {
    employee_id: employeeId,
    start: addDays(new Date(shift.start), dayDelta).toISOString(),
    end: addDays(new Date(shift.end), dayDelta).toISOString(),
    position: shift.position,
  };
}

// The shown week and the row order, page and limit live in the URL (?week=2026-12-07&order=name&page=2&limit=30) and are
// sent to the server, which picks, sorts and pages. The default order is left out; week, page and limit are always written.
export const DEFAULT_ORDER: RowOrder = "days";
const ORDERS: RowOrder[] = ["days", "name", "shifts", "hours"];

/** The order named in the URL; anything missing or unknown falls back to the default. */
export const parseOrder = (p: URLSearchParams): RowOrder => ORDERS.find((o) => o === p.get("order")) ?? DEFAULT_ORDER;

/** The Monday of the week named in the URL (any day of it will do); anything missing or unreal means this week. */
export function parseWeek(p: URLSearchParams, today: Date = new Date()): Date {
  const value = p.get("week") ?? "";
  const [, y, m, d] = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) ?? [];
  const date = new Date(Number(y), Number(m) - 1, Number(d));
  // Date rolls 31 February over into March, so only a date that reads back the same is real.
  return startOfWeek(y && toDateParam(date) === value ? date : today);
}

/** The page query string (no leading "?") for a week, order, page, limit and the list filters. */
export function scheduleQuery(week: Date, order: RowOrder, page: number, limit: Limit, filters: EmployeeFilters = NO_FILTERS): string {
  const parts = [`week=${toDateParam(week)}`];
  if (order !== DEFAULT_ORDER) parts.push(`order=${order}`);
  parts.push(...filterParams(filters), `page=${page}`, `limit=${limit}`);
  return parts.join("&");
}
