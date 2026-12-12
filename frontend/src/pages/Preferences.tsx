import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useState } from "react";
import { toast } from "sonner";
import { api } from "../api";
import { useAuth } from "../auth";
import { shiftHours, useShiftTypes } from "../shiftTypes";
import Dropdown from "../components/Dropdown";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Chip } from "../components/ui/chip";
import { Heading, Note, Title } from "../components/ui/typography";

export const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const DAYS_REQUIRED = 5;

export default function Preferences() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [picked, setShift] = useState<number | null>(user?.preferred_shift ?? null);
  const shiftTypes = useShiftTypes().data ?? [];
  const shift = (shiftTypes.find((t) => t.id === picked) ?? shiftTypes[0])?.id ?? null; // the first one until they choose
  const [days, setDays] = useState<number[]>(user?.preferred_days ?? [0, 1, 2, 3, 4]);
  const { data: locations = [] } = useQuery({ queryKey: ["locations"], queryFn: api.locations });
  const [locationId, setLocationId] = useState<number | null>(user?.preferred_location_id ?? null);

  const save = useMutation({
    mutationFn: () => api.setPreferences(user!.id, { shift: shift!, days, location_id: locationId }),
    onSuccess: () => { toast.success("Preferences saved."); qc.invalidateQueries({ queryKey: ["me"] }); qc.invalidateQueries({ queryKey: ["users"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleDay = (d: number) => {
    setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));
  };
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(); };

  return (
    <Card>
      <Title>My preferences</Title>
      <form className="grid gap-2" onSubmit={submit}>
        <Heading className="mt-6">Preferred shift</Heading>
        <div className="flex flex-wrap gap-2">
          {shiftTypes.map((t) => (
            <Chip key={t.id} type="radio" name="shift" checked={shift === t.id} onChange={() => setShift(t.id)}>{t.name}, {shiftHours(t)}</Chip>
          ))}
        </div>
        <Heading>Preferred working days (choose {DAYS_REQUIRED})</Heading>
        <div className="flex flex-wrap gap-2">
          {DAY_NAMES.map((name, d) => (
            <Chip key={d} type="checkbox" checked={days.includes(d)} onChange={() => toggleDay(d)}>{name}</Chip>
          ))}
        </div>
        <Note aria-live="polite">{days.length} of {DAYS_REQUIRED} selected</Note>
        <Heading>Preferred location (optional)</Heading>
        <Dropdown className="max-w-[320px]" aria-label="Preferred location" value={String(locationId ?? "")} onChange={(v) => setLocationId(v ? Number(v) : null)}
                  options={[{ value: "", label: "No preference" }, ...locations.map((l) => ({ value: String(l.id), label: l.name }))]} />
        <div><Button disabled={shift === null || days.length !== DAYS_REQUIRED || save.isPending}>Save preferences</Button></div>
      </form>
    </Card>
  );
}
