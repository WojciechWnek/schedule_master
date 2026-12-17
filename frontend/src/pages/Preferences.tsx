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
  // Everything is optional: the form starts as it was saved, and nothing chosen means no preference.
  const [shift, setShift] = useState<number | null>(user?.preferred_shift ?? null);
  const shiftTypes = useShiftTypes().data ?? [];
  const [days, setDays] = useState<number[]>(user?.preferred_days ?? []);
  const [locationIds, setLocationIds] = useState<number[]>(user?.preferred_location_ids ?? []);

  const save = useMutation({
    mutationFn: () => api.setPreferences(user!.id, { shift, days, location_ids: locationIds }),
    onSuccess: () => { toast.success("Preferences saved."); qc.invalidateQueries({ queryKey: ["me"] }); qc.invalidateQueries({ queryKey: ["users"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(); };

  return (
    <Page title="My preferences">
      <form className="grid gap-2" onSubmit={submit}>
        <Heading className="mt-6">Preferred shift</Heading>
        <ShiftPicker emptyLabel="No preference" shiftTypes={shiftTypes} value={shift} onChange={setShift} />
        <Heading>Preferred working days</Heading>
        <DayPicker value={days} onChange={setDays} />
        <Note aria-live="polite">{days.length} selected</Note>
        <Heading>Preferred locations</Heading>
        <LocationDropdown className="max-w-[320px]" emptyLabel="No preference" value={locationIds} onChange={setLocationIds} />
        <div className="mt-2 flex justify-end"><Button disabled={save.isPending}>Save preferences</Button></div>
      </form>
    </Page>
  );
}
