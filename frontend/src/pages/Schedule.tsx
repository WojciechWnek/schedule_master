import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { api, AutoScheduleResult, ScheduleMode, Shift, User } from "../api";
import { useAuth } from "../auth";
import ShiftDialog, { DialogState } from "./ShiftDialog";


function startOfWeek(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); // Monday
  return x;
}
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
const dayFrac = (iso: string) => { const d = new Date(iso); return (d.getHours() * 60 + d.getMinutes()) / 1440; };
const hm = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

const MODES: { value: ScheduleMode; name: string; help: string }[] = [
  { value: "preferences", name: "Follow preferences", help: "Schedules everyone exactly on their preferred shift and days." },
  { value: "coverage", name: "Ensure coverage", help: "Follows preferences, then fills gaps so every shift (1st and 2nd, every day) has at least one person." },
];

export default function Schedule() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const isManager = user?.role === "manager";
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [autoOpen, setAutoOpen] = useState(false);
  const [mode, setMode] = useState<ScheduleMode>("preferences");
  const [result, setResult] = useState<AutoScheduleResult | null>(null);
  const [autoError, setAutoError] = useState("");
  const auto = useMutation({
    mutationFn: () => api.autoSchedule(weekStart, mode),
    onSuccess: (r) => { setResult(r); setAutoError(""); qc.invalidateQueries({ queryKey: ["shifts"] }); },
    onError: (e: Error) => { setResult(null); setAutoError(e.message); },
  });
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);
  const weekEnd = addDays(weekStart, 7);

  const { data: users = [] } = useQuery({ queryKey: ["users"], queryFn: api.users });
  const { data: shifts = [], isLoading } = useQuery({
    queryKey: ["shifts", weekStart.toISOString()],
    queryFn: () => api.shifts(weekStart, weekEnd),
  });
  const rows: User[] = users.filter((u) => u.is_active || shifts.some((s) => s.employee_id === u.id));

  const cellShifts = (empId: number, day: Date): Shift[] =>
    shifts.filter((s) => s.employee_id === empId && sameDay(new Date(s.start), day));

  const hours = (empId: number) =>
    shifts.filter((s) => s.employee_id === empId).reduce((t, s) => t + (+new Date(s.end) - +new Date(s.start)) / 3_600_000, 0);

  return (
    <div>
      <div className="toolbar">
        <button onClick={() => setWeekStart(addDays(weekStart, -7))}>←</button>
        <button onClick={() => setWeekStart(startOfWeek(new Date()))}>Today</button>
        <button onClick={() => setWeekStart(addDays(weekStart, 7))}>→</button>
        <h2>{days[0].toLocaleDateString([], { day: "numeric", month: "short" })} – {days[6].toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" })}</h2>
        {isLoading && <span className="note">Loading…</span>}
        {isManager && <button className="primary" style={{ marginLeft: "auto" }} onClick={() => { setAutoOpen(!autoOpen); setResult(null); setAutoError(""); }}>Auto-schedule</button>}
      </div>
      {isManager && autoOpen && (
        <div className="card">
          <h3>Auto-schedule this week</h3>
          {MODES.map((m) => (
            <div key={m.value} className="mode">
              <label>
                <input type="radio" name="mode" checked={mode === m.value} onChange={() => { setMode(m.value); setResult(null); }} /> <strong>{m.name}</strong>
              </label>
              <small>{m.help}</small>
            </div>
          ))}
          <p className="note">1st shift 06:00–14:00, 2nd shift 14:00–22:00. Existing shifts are never changed; overlapping ones are skipped.</p>
          <button className="primary" disabled={auto.isPending} onClick={() => auto.mutate()}>{auto.isPending ? "Scheduling…" : "Run"}</button>
          {autoError && <p className="error" role="alert">{autoError}</p>}
          {result && (
            <div>
              <p>Created {result.created.length} shift(s).</p>
              {result.uncovered.length > 0 && <><strong>Not covered:</strong><ul>{result.uncovered.map((m) => <li key={m}>{m}</li>)}</ul></>}
              {result.skipped.length > 0 && <><strong>Skipped:</strong><ul>{result.skipped.map((m) => <li key={m}>{m}</li>)}</ul></>}
            </div>
          )}
        </div>
      )}
      <div className="grid-wrap">
        <table className="grid">
          <thead>
            <tr>
              <th>Employee</th>
              {days.map((d) => (
                <th key={+d} className={sameDay(d, new Date()) ? "today" : ""}>
                  {d.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })}
                </th>
              ))}
              <th>Hours</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id}>
                <th className="rowhead">{u.name}</th>
                {days.map((d) => (
                  <td key={+d} data-label={d.toLocaleDateString([], { weekday: "long" })} className={isManager ? "clickable" : ""}
                      onClick={() => isManager && setDialog({ employeeId: u.id, date: d })}>
                    {cellShifts(u.id, d).map((s) => (
                      <div key={s.id} className={"shift" + (s.warnings?.length ? " flagged" : "")} title={[s.position, ...(s.warnings ?? [])].filter(Boolean).join("\n")}
                           onClick={(e) => { e.stopPropagation(); isManager && setDialog({ employeeId: u.id, date: d, shift: s }); }}>
                        {hm(s.start)}–{hm(s.end)}
                        {s.position && <small>{s.position}</small>}
                        <span className="track" aria-hidden="true"><i style={{ left: `${dayFrac(s.start) * 100}%`, width: `${Math.max(2, ((+new Date(s.end) - +new Date(s.start)) / 864000))}%` }} /></span>
                      </div>
                    ))}
                  </td>
                ))}
                <td className="hours" data-label="Hours">{hours(u.id).toFixed(1)}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={9} className="center empty-row">No employees yet. A manager can add people under Employees.</td></tr>}
          </tbody>
        </table>
      </div>
      {dialog && <ShiftDialog state={dialog} users={users.filter((u) => u.is_active || u.id === dialog.employeeId)} onClose={() => setDialog(null)} />}
    </div>
  );
}

