import { describe, expect, it } from "vitest";
import type { Shift, TimeOff } from "./api";
import { addDays } from "./dates";
import { hoursInWeek, movedShift, parseOrder, parseWeek, scheduleQuery, segmentKey, segmentsByCell, timeOffByCell, weekWarnings } from "./schedule";

const WEEK = Array.from({ length: 7 }, (_, i) => addDays(new Date(2030, 0, 7), i)); // Mon 7 Jan .. Sun 13 Jan, local midnights

let id = 0;
const shift = (employee_id: number, start: Date, end: Date): Shift =>
  ({ id: ++id, employee_id, start: start.toISOString(), end: end.toISOString(), position: "", published: true, warnings: [] });

describe("segmentsByCell", () => {
  it("puts a same-day shift in one cell", () => {
    const cells = segmentsByCell([shift(1, new Date(2030, 0, 8, 9), new Date(2030, 0, 8, 17))], WEEK);
    expect([...cells.keys()]).toEqual([segmentKey(1, 1)]);
    const [seg] = cells.get(segmentKey(1, 1))!;
    expect(seg.fromPrev).toBe(false);
    expect(seg.toNext).toBe(false);
  });

  it("splits a night shift across both days it touches", () => {
    const cells = segmentsByCell([shift(1, new Date(2030, 0, 8, 22), new Date(2030, 0, 9, 6))], WEEK);
    const first = cells.get(segmentKey(1, 1))![0];
    const second = cells.get(segmentKey(1, 2))![0];
    expect([first.fromPrev, first.toNext]).toEqual([false, true]);
    expect([second.fromPrev, second.toNext]).toEqual([true, false]);
    expect(first.end).toEqual(WEEK[2]); // clipped at midnight
    expect(second.start).toEqual(WEEK[2]);
    expect(first.shift).toBe(second.shift); // both segments still open the same shift
  });

  it("does not spill into the next day when a shift ends exactly at midnight", () => {
    const cells = segmentsByCell([shift(1, new Date(2030, 0, 8, 16), new Date(2030, 0, 9, 0))], WEEK);
    expect([...cells.keys()]).toEqual([segmentKey(1, 1)]);
    expect(cells.get(segmentKey(1, 1))![0].toNext).toBe(false);
  });

  it("shows the Sunday part of a shift that runs into next week, and the Monday part of one from last week", () => {
    const cells = segmentsByCell([
      shift(1, new Date(2030, 0, 13, 22), new Date(2030, 0, 14, 6)),
      shift(2, new Date(2030, 0, 6, 22), new Date(2030, 0, 7, 6)),
    ], WEEK);
    expect([...cells.keys()].sort()).toEqual([segmentKey(1, 6), segmentKey(2, 0)].sort());
  });

  it("keeps employees apart and handles a shift on the 23-hour DST day", () => {
    const dst = [...WEEK].map((_, i) => addDays(new Date(2030, 2, 25), i)); // week of the 31 March change
    const cells = segmentsByCell([shift(1, new Date(2030, 2, 31, 1), new Date(2030, 2, 31, 8)), shift(2, new Date(2030, 2, 31, 1), new Date(2030, 2, 31, 8))], dst);
    expect([...cells.keys()].sort()).toEqual([segmentKey(1, 6), segmentKey(2, 6)]);
  });
});

describe("hoursInWeek", () => {
  it("sums each employee's shifts", () => {
    const h = hoursInWeek([
      shift(1, new Date(2030, 0, 7, 9), new Date(2030, 0, 7, 17)),
      shift(1, new Date(2030, 0, 8, 9), new Date(2030, 0, 8, 13)),
      shift(2, new Date(2030, 0, 9, 9), new Date(2030, 0, 9, 10)),
    ], WEEK);
    expect(h.get(1)).toBe(12);
    expect(h.get(2)).toBe(1);
  });

  it("counts only the part inside the visible week", () => {
    const h = hoursInWeek([
      shift(1, new Date(2030, 0, 13, 22), new Date(2030, 0, 14, 6)), // 2h this week, 6h next
      shift(2, new Date(2030, 0, 6, 22), new Date(2030, 0, 7, 6)), // 6h this week
    ], WEEK);
    expect(h.get(1)).toBe(2);
    expect(h.get(2)).toBe(6);
  });

  it("ignores shifts entirely outside the week", () => {
    expect(hoursInWeek([shift(1, new Date(2030, 0, 20, 9), new Date(2030, 0, 20, 17))], WEEK).size).toBe(0);
  });
});

describe("movedShift", () => {
  const local = (iso: string) => { const d = new Date(iso); return [d.getDate(), d.getHours(), d.getMinutes()]; };

  it("changes the day and employee, keeping times and position", () => {
    const s = { ...shift(1, new Date(2030, 0, 8, 22), new Date(2030, 0, 9, 6)), position: "Bar" };
    const moved = movedShift(s, 2, 3);
    expect([moved.employee_id, moved.position]).toEqual([2, "Bar"]);
    expect(local(moved.start)).toEqual([11, 22, 0]);
    expect(local(moved.end)).toEqual([12, 6, 0]);
  });

  it("keeps wall-clock times across the DST change", () => {
    const moved = movedShift(shift(1, new Date(2030, 2, 29, 9), new Date(2030, 2, 29, 17)), 1, 3); // Fri -> Mon
    expect(local(moved.start)).toEqual([1, 9, 0]);
    expect(local(moved.end)).toEqual([1, 17, 0]);
  });
});

describe("schedule URL state", () => {
  const url = (s: string) => new URLSearchParams(s);
  const monday = new Date(2030, 0, 7);
  it("leaves out the default order but always writes week, page and limit", () => {
    expect(scheduleQuery(monday, "days", 1, 10)).toBe("week=2030-01-07&page=1&limit=10");
    expect(scheduleQuery(monday, "name", 1, 30)).toBe("week=2030-01-07&order=name&page=1&limit=30");
    expect(scheduleQuery(monday, "hours", 2, "all")).toBe("week=2030-01-07&order=hours&page=2&limit=all");
  });
  it("writes the list filters before page and limit", () => {
    expect(scheduleQuery(monday, "name", 1, 10, { search: "ann b", shift: 2, days: [0, 2], location: "all" })).toBe("week=2030-01-07&order=name&q=ann%20b&shift=2&days=mon,wed&page=1&limit=10");
  });
  it("reads the week as its Monday, falling back to this week", () => {
    const today = new Date(2030, 2, 14, 15, 30); // a Thursday
    const thisWeek = new Date(2030, 2, 11);
    expect(parseWeek(url("week=2030-01-07"), today)).toEqual(monday);
    expect(parseWeek(url("week=2030-01-13"), today)).toEqual(monday); // the Sunday of that week
    for (const bad of ["", "week=", "week=bogus", "week=2030-02-31", "week=2030-13-01", "week=2030-1-7"]) {
      expect(parseWeek(url(bad), today)).toEqual(thisWeek);
    }
  });
  it("reads the order, falling back to the default for anything unknown", () => {
    expect(parseOrder(url("order=shifts"))).toBe("shifts");
    expect(parseOrder(url("order=hours&page=2"))).toBe("hours");
    expect(parseOrder(url(""))).toBe("days");
    expect(parseOrder(url("order=bogus"))).toBe("days");
    expect(parseOrder(url("order="))).toBe("days");
  });
  it("round-trips", () => {
    for (const order of ["days", "name", "shifts", "hours"] as const) expect(parseOrder(url(scheduleQuery(monday, order, 2, 10)))).toBe(order);
  });
});

describe("weekWarnings", () => {
  const warned = (day: number, warnings: string[]) => ({ ...shift(1, new Date(2030, 0, day, 9), new Date(2030, 0, day, 20)), warnings });
  it("lists each warning once, naming the day of daily ones", () => {
    const weekly = "Weekly hours would be 55.0h (limit 48h)";
    const daily = "Daily hours would be 11.0h (limit 10h)";
    const found = weekWarnings([warned(8, [daily, weekly]), warned(7, [daily, weekly])], WEEK[0]);
    expect(found.get(1)).toEqual([weekly, `Mon: ${daily}`, `Tue: ${daily}`]);
  });
  it("ignores shifts that started outside the week, and people with nothing to report", () => {
    expect(weekWarnings([warned(6, ["Weekly hours would be 55.0h (limit 48h)"]), warned(7, [])], WEEK[0]).size).toBe(0);
  });
});

describe("timeOffByCell", () => {
  const off = (user_id: number, start_date: string, end_date: string, note = ""): TimeOff => ({ id: 1, user_id, start_date, end_date, note, warnings: [] });

  it("marks each day of the range for that person, ends included", () => {
    const cells = timeOffByCell([off(1, "2030-01-08", "2030-01-10", "Trip")], WEEK);
    expect([...cells.keys()]).toEqual([segmentKey(1, 1), segmentKey(1, 2), segmentKey(1, 3)]);
    expect(cells.get(segmentKey(1, 2))).toBe("Trip");
  });

  it("clips a range that starts before or ends after the week", () => {
    const cells = timeOffByCell([off(2, "2029-12-30", "2030-01-08"), off(3, "2030-01-13", "2030-01-20")], WEEK);
    expect([...cells.keys()].sort()).toEqual([segmentKey(2, 0), segmentKey(2, 1), segmentKey(3, 6)].sort());
  });
});
