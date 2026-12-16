import { ReactNode } from "react";
import { DAY_NAMES } from "../days";
import { Chip } from "./ui/chip";

/** Weekdays as toggle chips; the value is day numbers (0 = Monday), kept in order. */
export default function DayPicker({ value, onChange, small, markOf }: {
  value: number[]; onChange: (days: number[]) => void; small?: boolean; markOf?: (day: number) => ReactNode;
}) {
  const toggle = (d: number) => onChange(value.includes(d) ? value.filter((x) => x !== d) : [...value, d].sort());
  return (
    <div className="flex flex-wrap gap-2">
      {DAY_NAMES.map((name, d) => <Chip key={d} small={small} className={markOf && "gap-1 px-2.5"} type="checkbox" checked={value.includes(d)} onChange={() => toggle(d)}>{name}{markOf?.(d)}</Chip>)}
    </div>
  );
}
