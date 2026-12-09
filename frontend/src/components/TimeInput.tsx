import { InputHTMLAttributes } from "react";

/** Matches "00:00" to "23:59". */
export const CLOCK_PATTERN = "([01][0-9]|2[0-3]):[0-5][0-9]";

/** A 24-hour "HH:MM" field. <input type="time"> follows the OS locale (AM/PM on many machines), so this is a plain text input. */
export default function TimeInput({ value, onChange, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & { value: string; onChange: (v: string) => void }) {
  return (
    <input {...rest} type="text" inputMode="numeric" autoComplete="off" placeholder="HH:MM" maxLength={5} pattern={CLOCK_PATTERN}
      title="24-hour time, e.g. 09:00 or 17:30" value={value} onChange={(e) => onChange(e.target.value)} />
  );
}
