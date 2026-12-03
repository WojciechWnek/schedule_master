import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth";

export const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAYS_REQUIRED = 5;

export default function Preferences() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [shift, setShift] = useState<1 | 2>(user?.preferred_shift ?? 1);
  const [days, setDays] = useState<number[]>(user?.preferred_days ?? [0, 1, 2, 3, 4]);
  const { data: locations = [] } = useQuery({ queryKey: ["locations"], queryFn: api.locations });
  const [locationId, setLocationId] = useState<number | null>(user?.preferred_location_id ?? null);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const save = useMutation({
    mutationFn: () => api.setPreferences(user!.id, { shift, days, location_id: locationId }),
    onSuccess: () => { setError(""); setMsg("Preferences saved."); qc.invalidateQueries({ queryKey: ["me"] }); qc.invalidateQueries({ queryKey: ["users"] }); },
    onError: (e: Error) => { setMsg(""); setError(e.message); },
  });

  const toggleDay = (d: number) => {
    setMsg("");
    setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));
  };
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(); };

  return (
    <div className="card">
      <h1>My preferences</h1>
      <form className="prefs" onSubmit={submit}>
        <h2 style={{ marginTop: 24 }}>Preferred shift</h2>
        <div className="chips">
          <label className="chip"><input type="radio" name="shift" checked={shift === 1} onChange={() => setShift(1)} /> 1st shift, 06:00–14:00</label>
          <label className="chip"><input type="radio" name="shift" checked={shift === 2} onChange={() => setShift(2)} /> 2nd shift, 14:00–22:00</label>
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
        <select style={{ maxWidth: 320 }} value={locationId ?? ""} onChange={(e) => { setMsg(""); setLocationId(e.target.value ? Number(e.target.value) : null); }}>
          <option value="">No preference</option>
          {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
        {error && <p className="error" role="alert">{error}</p>}
        {msg && <p role="status">{msg}</p>}
        <div><button className="primary" disabled={days.length !== DAYS_REQUIRED || save.isPending}>Save preferences</button></div>
      </form>
    </div>
  );
}
