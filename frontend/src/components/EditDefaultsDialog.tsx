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
import { Label } from "./ui/label";

interface Props { user: User; defaults: Defaults | undefined; shiftTypes: ShiftType[] }

/** "Edit" button opening the manager-only default preferences of one employee. */
export default function EditDefaultsDialog({ user, defaults, shiftTypes }: Props) {
  const qc = useQueryClient();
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
      <Fieldset legend="Shift"><ShiftPicker small emptyLabel="Not set" shiftTypes={shiftTypes} value={shift} onChange={setShift} /></Fieldset>
      <Fieldset legend={`Working days (choose ${DAYS_REQUIRED}, or none)`}>
        <DayPicker small value={days} onChange={setDays} />
        <p className={daysOk ? "text-sm text-muted-foreground" : "text-sm font-medium text-destructive"} aria-live="polite">{days.length} of {DAYS_REQUIRED} selected</p>
      </Fieldset>
      <Label>Location<LocationDropdown emptyLabel="Not set" value={locationId} onChange={setLocationId} /></Label>
    </FormDialog>
  );
}
