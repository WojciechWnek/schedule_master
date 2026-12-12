import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useState } from "react";
import { toast } from "sonner";
import { api } from "../api";
import { useAuth } from "../auth";
import { shiftHours, useShiftTypes } from "../shiftTypes";
import Dropdown from "../components/Dropdown";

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
    <div className="card">
      <h1>My preferences</h1>
      <form className="prefs" onSubmit={submit}>
        <h2 style={{ marginTop: 24 }}>Preferred shift</h2>
        <div className="chips">
          {shiftTypes.map((t) => (
            <label key={t.id} className="chip"><input type="radio" name="shift" checked={shift === t.id} onChange={() => setShift(t.id)} /> {t.name}, {shiftHours(t)}</label>
          ))}
        </div>
        <h2>Preferred working days (choose {DAYS_REQUIRED})</h2>
        <div className="chips">
          {DAY_NAMES.map((name, d) => (
            <label key={d} className="chip">
              <input type="checkbox" checked={days.includes(d)} onChange={() => toggleDay(d)} /> {name}
            </label>
          ))}
        </div>
        <p className="note" aria-live="polite">{days.length} of {DAYS_REQUIRED} selected</p>
        <h2>Preferred location (optional)</h2>
        <Dropdown style={{ maxWidth: 320 }} aria-label="Preferred location" value={String(locationId ?? "")} onChange={(v) => setLocationId(v ? Number(v) : null)}
                  options={[{ value: "", label: "No preference" }, ...locations.map((l) => ({ value: String(l.id), label: l.name }))]} />
        <div><button className="primary" disabled={shift === null || days.length !== DAYS_REQUIRED || save.isPending}>Save preferences</button></div>
      </form>
    </div>
  );
}
