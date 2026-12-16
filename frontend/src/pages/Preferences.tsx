import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useState } from "react";
import { toast } from "sonner";
import { api } from "../api";
import { useAuth } from "../auth";
import DayPicker from "../components/DayPicker";
import LocationDropdown from "../components/LocationDropdown";
import Page from "../components/Page";
import ShiftPicker from "../components/ShiftPicker";
import { useShiftTypes } from "../shiftTypes";
import { Button } from "../components/ui/button";
import { Heading, Note } from "../components/ui/typography";

export default function Preferences() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [picked, setShift] = useState<number | null>(user?.preferred_shift ?? null);
  const shiftTypes = useShiftTypes().data ?? [];
  const shift = (shiftTypes.find((t) => t.id === picked) ?? shiftTypes[0])?.id ?? null; // the first one until they choose
  // Monday to Friday is only the starting suggestion: someone who saved no days keeps none.
  const [days, setDays] = useState<number[]>(user?.preferred_days ?? (user?.preferred_shift ? [] : [0, 1, 2, 3, 4]));
  const [locationIds, setLocationIds] = useState<number[]>(user?.preferred_location_ids ?? []);

  const save = useMutation({
    mutationFn: () => api.setPreferences(user!.id, { shift: shift!, days, location_ids: locationIds }),
    onSuccess: () => { toast.success("Preferences saved."); qc.invalidateQueries({ queryKey: ["me"] }); qc.invalidateQueries({ queryKey: ["users"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(); };

  return (
    <Page title="My preferences">
      <form className="grid gap-2" onSubmit={submit}>
        <Heading className="mt-6">Preferred shift</Heading>
        <ShiftPicker shiftTypes={shiftTypes} value={shift} onChange={setShift} />
        <Heading>Preferred working days</Heading>
        <DayPicker value={days} onChange={setDays} />
        <Note aria-live="polite">{days.length} selected</Note>
        <Heading>Preferred locations (optional)</Heading>
        <LocationDropdown className="max-w-[320px]" aria-label="Preferred locations" emptyLabel="No preference" value={locationIds} onChange={setLocationIds} />
        <div><Button disabled={shift === null || save.isPending}>Save preferences</Button></div>
      </form>
    </Page>
  );
}
