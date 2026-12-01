import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { api, Shift, User } from "../api";
import { useAuth } from "../auth";
import ShiftDialog, { DialogState } from "./ShiftDialog";


function startOfWeek(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); // Monday
  return x;
}
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
const hm = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export default function Schedule() {
  const { user } = useAuth();
  const isManager = user?.role === "manager";
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [dialog, setDialog] = useState<DialogState | null>(null);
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
    <div className="card">
      <div className="toolbar">
        <button onClick={() => setWeekStart(addDays(weekStart, -7))}>←</button>
        <button onClick={() => setWeekStart(startOfWeek(new Date()))}>Today</button>
        <button onClick={() => setWeekStart(addDays(weekStart, 7))}>→</button>
        <h2>{days[0].toLocaleDateString()} – {days[6].toLocaleDateString()}</h2>
        {isLoading && <span>Loading…</span>}
      </div>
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
                  <td key={+d} className={isManager ? "clickable" : ""}
                      onClick={() => isManager && setDialog({ employeeId: u.id, date: d })}>
                    {cellShifts(u.id, d).map((s) => (
                      <div key={s.id} className="shift" title={s.position}
                           onClick={(e) => { e.stopPropagation(); isManager && setDialog({ employeeId: u.id, date: d, shift: s }); }}>
                        {hm(s.start)}–{hm(s.end)}
                        {s.position && <small>{s.position}</small>}
                      </div>
                    ))}
                  </td>
                ))}
                <td className="hours">{hours(u.id).toFixed(1)}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={9} className="center">No employees yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {dialog && <ShiftDialog state={dialog} users={users.filter((u) => u.is_active)} onClose={() => setDialog(null)} />}
    </div>
  );
}

