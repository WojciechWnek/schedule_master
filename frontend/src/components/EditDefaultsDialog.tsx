import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { api, Defaults, ShiftType, User } from "../api";
import { DAYS_REQUIRED } from "../days";
import DayPicker from "./DayPicker";
import EditButton from "./EditButton";
import { Fieldset } from "./Field";
import FormDialog from "./FormDialog";
import LocationDropdown from "./LocationDropdown";
import ShiftPicker from "./ShiftPicker";
import SourceLegend from "./SourceLegend";
import { Label } from "./ui/label";
import { Pill } from "./ui/pill";
import { useLocations } from "../locations";

interface Props { user: User; defaults: Defaults | undefined; shiftTypes: ShiftType[] }

/** "Edit" button opening the manager-only default preferences of one employee. */
export default function EditDefaultsDialog({ user, defaults, shiftTypes }: Props) {
  const qc = useQueryClient();
  const { data: locations = [] } = useLocations();
  const [shift, setShift] = useState<number | null>(null);
  const [days, setDays] = useState<number[]>([]);
  const [locationId, setLocationId] = useState<number | null>(null);
  const save = useMutation({
    mutationFn: () => api.setDefaults(user.id, { shift, days: days.length ? days : null, location_id: locationId }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["users"] });
      toast.success(`Saved defaults for ${user.name}.`);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const reset = () => { setShift(defaults?.shift ?? null); setDays(defaults?.days ?? []); setLocationId(defaults?.location_id ?? null); };
  const daysOk = days.length === 0 || days.length === DAYS_REQUIRED;
  // Green for what the employee chose themselves; yellow for what the manager picks instead.
  const tone = (preferred: boolean, assigned: boolean) => (preferred ? "preferred" : assigned ? "assigned" : undefined);
  const ownLocation = locations.find((l) => l.id === user.preferred_location_id);

  return (
    <FormDialog
      // disabled until the saved defaults have loaded, so saving can't wipe them with an empty form
      trigger={<EditButton tooltip="Edit default preferences" label={`Edit ${user.name}`} disabled={!defaults} />}
      title={`Default preferences for ${user.name}`}
      description={<>
        Only managers can see these. Auto-schedule uses them when {user.name} hasn't chosen their own.
        {(user.preferred_shift || user.preferred_days) && ` ${user.name} has chosen their own preferences, which come first.`}
      </>}
      scroll onOpen={reset} onSubmit={() => save.mutateAsync()} disabled={!daysOk}>
      <SourceLegend />
      <Fieldset legend="Shift">
        <ShiftPicker small emptyLabel="Not set" shiftTypes={shiftTypes} value={shift} onChange={setShift} toneOf={(id) => tone(user.preferred_shift === id, shift === id)} />
      </Fieldset>
      <Fieldset legend={`Working days (choose ${DAYS_REQUIRED}, or none)`}>
        <DayPicker small value={days} onChange={setDays} toneOf={(d) => tone(!!user.preferred_days?.includes(d), days.includes(d))} />
        <p className={daysOk ? "text-sm text-muted-foreground" : "text-sm font-medium text-destructive"} aria-live="polite">{days.length} of {DAYS_REQUIRED} selected</p>
      </Fieldset>
      <Label>Location
        <LocationDropdown emptyLabel="Not set" value={locationId} onChange={setLocationId}
                          className={locationId === null ? undefined : locationId === user.preferred_location_id ? "border-preferred-edge bg-preferred" : "border-assigned-edge bg-assigned"} />
      </Label>
      {ownLocation && <p className="text-sm text-muted-foreground">{user.name} prefers <Pill tone="preferred" className="text-foreground">{ownLocation.name}</Pill></p>}
    </FormDialog>
  );
}
