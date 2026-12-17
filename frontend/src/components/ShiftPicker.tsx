import { ReactNode, useId } from "react";
import { ShiftType } from "../api";
import { shiftHours } from "../shiftTypes";
import { Chip } from "./ui/chip";
import { Truncate } from "./ui/truncate";

/** One shift type as radio chips. `emptyLabel` adds a choice for none. */
export default function ShiftPicker({ shiftTypes, value, onChange, emptyLabel, small, markOf }: {
  shiftTypes: ShiftType[]; value: number | null; onChange: (id: number | null) => void; emptyLabel?: string; small?: boolean; markOf?: (id: number) => ReactNode;
}) {
  const name = useId();
  const options = [
    ...(emptyLabel ? [{ id: null, label: <>{emptyLabel}</> }] : []),
    ...shiftTypes.map((t) => ({ id: t.id, label: <><Truncate className="max-w-[180px]">{t.name}</Truncate><span className="whitespace-nowrap">{shiftHours(t)}</span></> })),
  ];
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => <Chip key={o.id ?? "none"} small={small} type="radio" name={name} checked={value === o.id} onChange={() => onChange(o.id)}>{o.label}{o.id !== null && markOf?.(o.id)}</Chip>)}
    </div>
  );
}
