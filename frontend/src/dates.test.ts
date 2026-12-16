import { afterEach, describe, expect, it, vi } from "vitest";
import { addDays, daySpans, formatDateTime, formatTime, sameDay, shiftLength, startOfWeek, toOffsetISO } from "./dates";

afterEach(() => vi.restoreAllMocks());

describe("toOffsetISO", () => {
  it("keeps local wall-clock time and the winter offset", () => {
    expect(toOffsetISO(new Date(2030, 0, 7, 0, 0, 0))).toBe("2030-01-07T00:00:00+01:00");
  });

  it("uses the summer offset after the DST change", () => {
    expect(toOffsetISO(new Date(2030, 3, 1, 12, 30, 5))).toBe("2030-04-01T12:30:05+02:00");
  });

  it("zero-pads every field", () => {
    expect(toOffsetISO(new Date(2030, 1, 3, 4, 5, 6))).toBe("2030-02-03T04:05:06+01:00");
  });

  it("formats zero, negative and half-hour offsets", () => {
    const at = (minutesWest: number) => {
      vi.spyOn(Date.prototype, "getTimezoneOffset").mockReturnValue(minutesWest);
      return toOffsetISO(new Date(2030, 0, 7, 9, 0, 0)).slice(-6);
    };
    expect(at(0)).toBe("+00:00");
    expect(at(300)).toBe("-05:00");
    expect(at(-330)).toBe("+05:30");
    expect(at(210)).toBe("-03:30");
  });

  it("round-trips to the same instant", () => {
    const d = new Date(2030, 6, 15, 18, 45, 0);
    expect(new Date(toOffsetISO(d)).getTime()).toBe(d.getTime());
  });
});

describe("startOfWeek", () => {
  it("returns the Monday at local midnight for any day of the week", () => {
    for (let day = 7; day <= 13; day++) { // Mon 2030-01-07 .. Sun 2030-01-13
      const s = startOfWeek(new Date(2030, 0, day, 15, 30));
      expect([s.getFullYear(), s.getMonth(), s.getDate(), s.getHours(), s.getMinutes()]).toEqual([2030, 0, 7, 0, 0]);
    }
  });

  it("treats Sunday as the end of the week, not the start", () => {
    expect(startOfWeek(new Date(2030, 0, 6)).getDate()).toBe(31); // Sun 6 Jan -> Mon 31 Dec 2029
  });

  it("works across a month and year boundary", () => {
    const s = startOfWeek(new Date(2030, 0, 1)); // Tue
    expect([s.getFullYear(), s.getMonth(), s.getDate()]).toEqual([2029, 11, 31]);
  });

  it("does not mutate its argument", () => {
    const d = new Date(2030, 0, 10, 12);
    startOfWeek(d);
    expect(d.getDate()).toBe(10);
  });
});

describe("addDays", () => {
  it("adds and subtracts calendar days", () => {
    expect(addDays(new Date(2030, 0, 31), 1).getMonth()).toBe(1);
    expect(addDays(new Date(2030, 0, 7), -7).getDate()).toBe(31);
  });

  it("keeps local midnight across the DST change (a week is not always 168 hours)", () => {
    const monday = new Date(2030, 2, 25); // week containing the 31 March change
    const next = addDays(monday, 7);
    expect([next.getMonth(), next.getDate(), next.getHours()]).toEqual([3, 1, 0]);
    expect((+next - +monday) / 3600000).toBe(167);
  });

  it("does not mutate its argument", () => {
    const d = new Date(2030, 0, 7);
    addDays(d, 3);
    expect(d.getDate()).toBe(7);
  });
});

describe("sameDay", () => {
  it("compares calendar days regardless of time", () => {
    expect(sameDay(new Date(2030, 0, 7, 0, 1), new Date(2030, 0, 7, 23, 59))).toBe(true);
    expect(sameDay(new Date(2030, 0, 7, 23, 59), new Date(2030, 0, 8, 0, 0))).toBe(false);
  });
});

describe("24-hour display", () => {
  it("formats times without AM/PM", () => {
    expect(formatTime(new Date(2030, 0, 7, 0, 5))).toBe("00:05");
    expect(formatTime(new Date(2030, 0, 7, 17, 30))).toBe("17:30");
  });
  it("formats date and time", () => {
    expect(formatDateTime(new Date(2030, 0, 7, 21, 0))).toBe("07/01/2030, 21:00");
  });
});

describe("daySpans", () => {
  it("places a shift on a midnight-to-midnight track, wrapping an overnight one", () => {
    expect(daySpans("06:00", "18:00")).toEqual([[0.25, 0.75]]);
    expect(daySpans("18:00", "06:00")).toEqual([[0.75, 1], [0, 0.25]]);
    expect(daySpans("18:00", "00:00")).toEqual([[0.75, 1]]);
  });
  it("gives the length, across midnight too", () => {
    expect(shiftLength("06:00", "15:00")).toBe("9 h");
    expect(shiftLength("22:00", "06:30")).toBe("8 h 30 min");
  });
});
