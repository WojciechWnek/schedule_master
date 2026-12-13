import { ComponentPropsWithoutRef } from "react";
import { useLocations } from "../locations";
import Dropdown from "./Dropdown";

type Props = Omit<ComponentPropsWithoutRef<typeof Dropdown>, "value" | "onChange" | "options"> & {
  value: number | null;
  onChange: (id: number | null) => void;
  emptyLabel: string;
};

export default function LocationDropdown({ value, onChange, emptyLabel, ...props }: Props) {
  const { data: locations = [] } = useLocations();
  return <Dropdown {...props} value={String(value ?? "")} onChange={(v) => onChange(v ? Number(v) : null)}
                   options={[{ value: "", label: emptyLabel }, ...locations.map((l) => ({ value: String(l.id), label: l.name }))]} />;
}
