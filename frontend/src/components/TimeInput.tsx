import { SelectHTMLAttributes } from "react";

/** "00:00", "00:30" … "23:30". */
export const HALF_HOURS = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);

/**
 * A 24-hour time picker in 30-minute steps. <input type="time"> follows the OS locale (AM/PM on many machines),
 * so this is a plain select. A value off the grid (e.g. an existing 09:15 shift) stays selectable so editing never changes it silently.
 */
export default function TimeInput({ value, onChange, ...rest }: Omit<SelectHTMLAttributes<HTMLSelectElement>, "value" | "onChange"> & { value: string; onChange: (v: string) => void }) {
  const options = value && !HALF_HOURS.includes(value) ? [...HALF_HOURS, value].sort() : HALF_HOURS;
  return (
    <select {...rest} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((t) => <option key={t} value={t}>{t}</option>)}
    </select>
  );
}
