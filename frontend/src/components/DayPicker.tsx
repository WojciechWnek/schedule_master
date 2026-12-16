import { DAY_NAMES } from "../days";
import { Chip, ChipTone } from "./ui/chip";

/** Weekdays as toggle chips; the value is day numbers (0 = Monday), kept in order. */
export default function DayPicker({ value, onChange, small, toneOf }: {
  value: number[]; onChange: (days: number[]) => void; small?: boolean; toneOf?: (day: number) => ChipTone | undefined;
}) {
  const toggle = (d: number) => onChange(value.includes(d) ? value.filter((x) => x !== d) : [...value, d].sort());
  return (
    <div className="flex flex-wrap gap-2">
      {DAY_NAMES.map((name, d) => <Chip key={d} small={small} tone={toneOf?.(d)} type="checkbox" checked={value.includes(d)} onChange={() => toggle(d)}>{name}</Chip>)}
    </div>
  );
}
