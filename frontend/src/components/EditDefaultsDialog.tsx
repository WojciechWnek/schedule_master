import { useMutation, useQueryClient } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { api, Defaults, ShiftType, User } from "../api";
import { effectivePrefs, sameChoices } from "../employees";
import { useLocations } from "../locations";
import DayPicker from "./DayPicker";
import EditButton from "./EditButton";
import { Fieldset } from "./Field";
import FormDialog from "./FormDialog";
import LocationDropdown from "./LocationDropdown";
import ShiftPicker from "./ShiftPicker";
import SourceMark from "./SourceMark";
import { Button } from "./ui/button";
import { Pill } from "./ui/pill";
import { Truncate } from "./ui/truncate";

interface Props { user: User; defaults: Defaults | undefined; shiftTypes: ShiftType[] }

/** "Edit" button opening one employee's shift, days and locations, where a manager can override their own choice. */
export default function EditDefaultsDialog({ user, defaults, shiftTypes }: Props) {
  const qc = useQueryClient();
  const { data: locations = [] } = useLocations();
  const [shift, setShift] = useState<number | null>(null);
  const [days, setDays] = useState<number[]>([]);
  const [locationIds, setLocationIds] = useState<number[]>([]);
  const save = useMutation({
    mutationFn: () => api.setDefaults(user.id, { shift, days: days.length ? days : null, location_ids: locationIds }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["users"] });
      toast.success(`Saved ${user.name}'s settings.`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const ownDays = user.preferred_days ?? [];
  const ownPlaces = user.preferred_location_ids ?? [];
  const fill = (d?: Defaults) => {
    const now = effectivePrefs(user, d);
    setShift(now.shift);
    setDays(now.days ?? []);
    setLocationIds(now.locations ?? []);
  };
  const isOwn = shift === user.preferred_shift && sameChoices(days, ownDays) && sameChoices(locationIds, ownPlaces);

  // A person icon on what they prefer (chosen or not), a manager icon on what is chosen beyond that.
  const mark = (preferred: boolean, chosen: boolean) =>
    preferred ? <SourceMark source="preferred" label={`preferred by ${user.name}`} />
      : chosen ? <SourceMark source="manager" label="set by a manager" /> : null;
  const ownLocations = locations.filter((l) => ownPlaces.includes(l.id));

  return (
    <FormDialog
      // disabled until the saved settings have loaded, so saving can't wipe them with an empty form
      trigger={<EditButton tooltip="Edit shift, days and locations" label={`Edit ${user.name}`} disabled={!defaults} />}
      title={`Shift, days and locations for ${user.name}`}
      description={`What you set here wins over ${user.name}'s own preferences. Anything left empty uses theirs. Only managers can see your changes.`}
      className="sm:max-w-xl" scroll onOpen={() => fill(defaults)} onSubmit={() => save.mutateAsync()}
      start={<Button type="button" variant="outline" disabled={isOwn} onClick={() => fill()}><RotateCcw aria-hidden="true" />Reset to preferred</Button>}>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><SourceMark source="preferred" label="icon" />Preferred by {user.name}</span>
        <span className="inline-flex items-center gap-1.5"><SourceMark source="manager" label="icon" />Set by a manager</span>
      </p>
      <Fieldset legend="Shift">
        <ShiftPicker small emptyLabel={user.preferred_shift ? undefined : "Not set"} shiftTypes={shiftTypes} value={shift} onChange={setShift}
                     markOf={(id) => mark(id === user.preferred_shift, id === shift)} />
      </Fieldset>
      <Fieldset legend="Working days">
        <DayPicker small value={days} onChange={setDays} markOf={(d) => mark(ownDays.includes(d), days.includes(d))} />
      </Fieldset>
      <Fieldset legend="Locations">
        <LocationDropdown small emptyLabel="Not set" value={locationIds} onChange={setLocationIds}
                          markOf={(id) => mark(ownPlaces.includes(id), locationIds.includes(id))} />
      </Fieldset>
      <p className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
        {user.name} prefers: {ownLocations.length ? ownLocations.map((l) => <Pill key={l.id}><Truncate className="max-w-[180px]">{l.name}</Truncate></Pill>) : "no location"}
      </p>
    </FormDialog>
  );
}
