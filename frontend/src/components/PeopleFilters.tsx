import { activeFilterCount, EmployeeFilters } from "../employees";
import { useLocations } from "../locations";
import { useShiftTypes } from "../shiftTypes";
import DayPicker from "./DayPicker";
import Dropdown from "./Dropdown";
import { Fieldset } from "./Field";
import FiltersMenu from "./FiltersMenu";
import SearchInput from "./SearchInput";
import { Label } from "./ui/label";

/** A dropdown filter: everyone, one of `items`, or people with none. */
function ChoiceFilter({ label, value, items, allLabel, noneLabel, onChange }: {
  label: string; value: "all" | "none" | number; items: { id: number; name: string }[]; allLabel: string; noneLabel: string;
  onChange: (value: "all" | "none" | number) => void;
}) {
  return (
    <Label>{label}
      <Dropdown value={String(value)} onChange={(v) => onChange(v === "all" || v === "none" ? v : +v)}
                options={[{ value: "all", label: allLabel }, ...items.map((i) => ({ value: String(i.id), label: i.name })), { value: "none", label: noneLabel }]} />
    </Label>
  );
}

/** The search box and Filters panel of a list of people. The page keeps the filters (in its URL) and applies changes. */
export default function PeopleFilters({ filters, onChange }: { filters: EmployeeFilters; onChange: (change: Partial<EmployeeFilters>) => void }) {
  const shiftTypes = useShiftTypes().data ?? [];
  const locations = useLocations().data ?? [];
  return (
    <div className="my-3 flex flex-wrap items-center gap-2.5" role="search" aria-label="Filter employees">
      <SearchInput label="Search by name or email" placeholder="Search name or email" value={filters.search} onChange={(search) => onChange({ search })} />
      <FiltersMenu count={activeFilterCount(filters)} onReset={() => onChange({ shift: "all", days: [], location: "all" })}>
        <ChoiceFilter label="Set shift" value={filters.shift} items={shiftTypes} allLabel="All shifts" noneLabel="No shift set"
                      onChange={(shift) => onChange({ shift })} />
        <Fieldset legend="Set days (all of)"><DayPicker small value={filters.days} onChange={(days) => onChange({ days })} /></Fieldset>
        <ChoiceFilter label="Set locations" value={filters.location} items={locations} allLabel="All locations" noneLabel="No location set"
                      onChange={(location) => onChange({ location })} />
      </FiltersMenu>
    </div>
  );
}
