import { describe, expect, it } from "vitest";
import type { Shift } from "./api";
import { addDays } from "./dates";
import { hoursInWeek, segmentKey, segmentsByCell } from "./schedule";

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
