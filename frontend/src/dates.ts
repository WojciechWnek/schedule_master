// Pure date helpers (no DOM/network), kept apart from api.ts and the pages so they can be unit-tested.

/** Local wall-clock time with its UTC offset (e.g. 2030-01-07T00:00:00+01:00); toISOString() would drop the offset. */
export function toOffsetISO(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const off = -d.getTimezoneOffset();
  const abs = Math.abs(off);
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}` +
    `${off >= 0 ? "+" : "-"}${p(Math.floor(abs / 60))}:${p(abs % 60)}`;
}

/** Monday 00:00 (local) of the week containing d. */
export function startOfWeek(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

/** "2026-12-07" for d's local calendar date (toISOString() would give the UTC one). */
export const toDateParam = (d: Date): string => toOffsetISO(d).slice(0, 10);

/** d shifted by n calendar days, keeping the local time of day (so it stays correct across DST changes). */
export const addDays = (d: Date, n: number): Date => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

export const sameDay = (a: Date, b: Date): boolean => a.toDateString() === b.toDateString();

// Times are always shown on the 24-hour clock, whatever the browser's locale (en-GB gives HH:mm).
const CLOCK = { hour: "2-digit", minute: "2-digit", hourCycle: "h23" } as const;

/** "09:00" / "17:30" in the viewer's local time. */
export const formatTime = (d: Date | string): string => new Date(d).toLocaleTimeString("en-GB", CLOCK);

/** "09/12/2026, 17:30" in the viewer's local time. */
export const formatDateTime = (d: Date | string): string =>
  new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", ...CLOCK });

const dayFraction = (clock: string) => {
  const [hours, minutes] = clock.split(":").map(Number);
  return (hours * 60 + minutes) / 1440;
};

/** The parts of a day, as [from, to] fractions, covered by "HH:MM" times. An end at or before the start wraps past midnight. */
export function daySpans(start: string, end: string): [number, number][] {
  const from = dayFraction(start), to = dayFraction(end);
  if (to > from) return [[from, to]];
  return to > 0 ? [[from, 1], [0, to]] : [[from, 1]];
}

/** How long it lasts, e.g. "9 h" or "8 h 30 min". */
export function shiftLength(start: string, end: string): string {
  const minutes = Math.round(daySpans(start, end).reduce((sum, [a, b]) => sum + b - a, 0) * 1440);
  return `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`;
}
