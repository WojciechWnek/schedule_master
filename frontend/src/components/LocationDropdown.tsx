import { ReactNode } from "react";
import { useLocations } from "../locations";
import Dropdown from "./Dropdown";

interface Props {
  value: number[];
  onChange: (ids: number[]) => void;
  emptyLabel: string;
  markOf?: (id: number) => ReactNode;
  className?: string;
  small?: boolean;
  "aria-label"?: string;
}

/** Any number of the configured locations: the chosen ones are pills above the list, which offers the rest. */
export default function LocationDropdown({ value, onChange, markOf, ...props }: Props) {
  const { data: locations = [] } = useLocations();
  return <Dropdown {...props} addLabel="Add a location" doneLabel="No more locations to add" multiple value={value.map(String)} onChange={(ids) => onChange(ids.map(Number))}
                   options={locations.map((l) => ({ value: String(l.id), label: l.name, mark: markOf?.(l.id) }))} />;
}
