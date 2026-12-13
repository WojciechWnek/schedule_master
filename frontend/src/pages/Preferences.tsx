import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useState } from "react";
import { toast } from "sonner";
import { api } from "../api";
import { useAuth } from "../auth";
import DayPicker from "../components/DayPicker";
import LocationDropdown from "../components/LocationDropdown";
import Page from "../components/Page";
import ShiftPicker from "../components/ShiftPicker";
import { DAYS_REQUIRED } from "../days";
import { useShiftTypes } from "../shiftTypes";
import { Button } from "../components/ui/button";
import { Heading, Note } from "../components/ui/typography";

export default function Preferences() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [picked, setShift] = useState<number | null>(user?.preferred_shift ?? null);
  const shiftTypes = useShiftTypes().data ?? [];
  const shift = (shiftTypes.find((t) => t.id === picked) ?? shiftTypes[0])?.id ?? null; // the first one until they choose
  const [days, setDays] = useState<number[]>(user?.preferred_days ?? [0, 1, 2, 3, 4]);
  const [locationId, setLocationId] = useState<number | null>(user?.preferred_location_id ?? null);

  const save = useMutation({
    mutationFn: () => api.setPreferences(user!.id, { shift: shift!, days, location_id: locationId }),
    onSuccess: () => { toast.success("Preferences saved."); qc.invalidateQueries({ queryKey: ["me"] }); qc.invalidateQueries({ queryKey: ["users"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(); };

  return (
    <Page title="My preferences">
      <form className="grid gap-2" onSubmit={submit}>
        <Heading className="mt-6">Preferred shift</Heading>
        <ShiftPicker shiftTypes={shiftTypes} value={shift} onChange={setShift} />
        <Heading>Preferred working days (choose {DAYS_REQUIRED})</Heading>
        <DayPicker value={days} onChange={setDays} />
        <Note aria-live="polite">{days.length} of {DAYS_REQUIRED} selected</Note>
        <Heading>Preferred location (optional)</Heading>
        <LocationDropdown className="max-w-[320px]" aria-label="Preferred location" emptyLabel="No preference" value={locationId} onChange={setLocationId} />
        <div><Button disabled={shift === null || days.length !== DAYS_REQUIRED || save.isPending}>Save preferences</Button></div>
      </form>
    </Page>
  );
}
