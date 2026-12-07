import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { api, AutoScheduleResult, ScheduleMode, User } from "../api";
import { useAuth } from "../auth";
import ConfirmButton from "../components/ConfirmButton";
import { addDays, sameDay, startOfWeek } from "../dates";
import { hoursInWeek, Segment, segmentKey, segmentsByCell } from "../schedule";
import ShiftDialog, { DialogState } from "./ShiftDialog";

const DAY_MS = 86_400_000;
const dayFrac = (d: Date, dayStart: Date) => (+d - +dayStart) / DAY_MS;
const hm = (d: Date | string) => new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const longDay = (d: Date) => d.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
/** Enter/Space activate an element that isn't a native button. */
const onActivate = (fn: () => void) => (e: KeyboardEvent) => {
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); fn(); }
};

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
  // The copy report doesn't time out, so remember it to close it once it no longer describes what's on screen. A new
  // id each time: sonner swallows a toast that reuses the id of one just dismissed.
  const copyReport = useRef<string | number>();
  const dismissCopyReport = useCallback(() => { if (copyReport.current !== undefined) toast.dismiss(copyReport.current); }, []);
  useEffect(() => dismissCopyReport, [dismissCopyReport]); // on leaving the page
  const auto = useMutation({
    mutationFn: () => api.autoSchedule(weekStart, mode),
    onSuccess: (r) => { setResult(r); qc.invalidateQueries({ queryKey: ["shifts"] }); },
    onError: (e: Error) => { setResult(null); toast.error(`Couldn't auto-schedule: ${e.message}`); },
  });
  const copy = useMutation({
    mutationFn: () => api.copyWeek(addDays(weekStart, -7), weekStart),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["shifts"] });
      if (!r.created.length && !r.skipped.length) { toast.info("The previous week has no shifts to copy."); return; }
      const title = `Copied ${r.created.length} shift(s) from the previous week as drafts. Publish the week when it's ready for employees.`;
      if (!r.skipped.length) { toast.success(title); return; }
      // The skipped list needs reading, so this one stays until closed, the next copy, or the week changes.
      copyReport.current = toast.warning(title, {
        duration: Infinity,
        description: <><strong>Skipped:</strong><ul className="toast-list">{r.skipped.map((m) => <li key={m}>{m}</li>)}</ul></>,
      });
    },
    onError: (e: Error) => toast.error(`Couldn't copy: ${e.message}`),
  });
  const clear = useMutation({
    mutationFn: () => api.clearWeek(weekStart),
    onSuccess: (r) => { toast.success(`Deleted ${r.deleted} shift(s).`); qc.invalidateQueries({ queryKey: ["shifts"] }); },
    onError: (e: Error) => toast.error(`Couldn't clear the week: ${e.message}`),
  });
  const publish = useMutation({
    mutationFn: (published: boolean) => api.publishWeek(weekStart, published),
    onSuccess: (r, published) => {
      toast.success(published ? `Published ${r.changed} shift(s). Employees can see them now.` : `Moved ${r.changed} shift(s) back to draft. Employees can't see them.`);
      qc.invalidateQueries({ queryKey: ["shifts"] });
    },
    onError: (e: Error) => toast.error(`Couldn't update the week: ${e.message}`),
  });
  const exportWeek = useMutation({
    mutationFn: (kind: "csv" | "ics") => api.exportShifts(kind, weekStart, addDays(weekStart, 7)),
    onError: (e: Error) => toast.error(`Couldn't export: ${e.message}`),
  });
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);
  const weekEnd = addDays(weekStart, 7);
  // Switching weeks clears the previous week's auto-schedule report, which no longer describes what's on screen.
  const goToWeek = (d: Date) => { setWeekStart(d); setResult(null); dismissCopyReport(); };

  const usersQ = useQuery({ queryKey: ["users"], queryFn: api.users });
  const shiftsQ = useQuery({
    queryKey: ["shifts", weekStart.toISOString()],
    queryFn: () => api.shifts(weekStart, weekEnd),
    placeholderData: keepPreviousData, // keep showing the old week (dimmed) instead of a blank grid while the next one loads
  });
  const users = usersQ.data ?? [];
  const shifts = useMemo(() => shiftsQ.data ?? [], [shiftsQ.data]);
  const loadError = usersQ.error ?? shiftsQ.error;
  // "Clear week" removes shifts that START in the week (same rule the server uses), so that's the number to confirm.
  const startingThis = shifts.filter((s) => +new Date(s.start) >= +weekStart && +new Date(s.start) < +weekEnd);
  const startingThisWeek = startingThis.length;
  const drafts = startingThis.filter((s) => !s.published).length; // only managers receive drafts from the API
  const weekBusy = shiftsQ.isPlaceholderData || copy.isPending || clear.isPending || publish.isPending;
  const rows: User[] = users.filter((u) => u.is_active || shifts.some((s) => s.employee_id === u.id));

  // Group once per data/week change instead of re-filtering every cell on every render.
  const cells = useMemo(() => segmentsByCell(shifts, days), [shifts, days]);
  const hours = useMemo(() => hoursInWeek(shifts, days), [shifts, days]);

  const openShift = (u: User, seg: Segment) => setDialog({ employeeId: u.id, date: days[seg.dayIndex], shift: seg.shift });

  return (
    <div>
      <div className="toolbar">
        <button onClick={() => goToWeek(addDays(weekStart, -7))} aria-label="Previous week">←</button>
        <button onClick={() => goToWeek(startOfWeek(new Date()))}>Today</button>
        <button onClick={() => goToWeek(addDays(weekStart, 7))} aria-label="Next week">→</button>
        <h2 aria-live="polite">{days[0].toLocaleDateString([], { day: "numeric", month: "short" })} – {days[6].toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" })}</h2>
        {(shiftsQ.isFetching || usersQ.isFetching) && <span className="note" role="status">Loading…</span>}
        <div className="actions" style={{ marginLeft: isManager ? undefined : "auto" }} role="group" aria-label="Export this week">
          <button disabled={exportWeek.isPending} onClick={() => exportWeek.mutate("csv")}>Export CSV</button>
          <button disabled={exportWeek.isPending} onClick={() => exportWeek.mutate("ics")}>Add to calendar (.ics)</button>
        </div>
        {isManager && (
          <div className="actions" style={{ marginLeft: "auto" }}>
            {drafts > 0
              ? <button className="primary" disabled={weekBusy} onClick={() => publish.mutate(true)}>{publish.isPending ? "Publishing…" : `Publish ${drafts} draft shift${drafts === 1 ? "" : "s"}`}</button>
              : startingThisWeek > 0 && (
                <ConfirmButton disabled={weekBusy} title="Unpublish this week?" confirmLabel="Unpublish" onConfirm={() => publish.mutate(false)}
                               description={`All ${startingThisWeek} shift(s) that start this week go back to draft. Employees will stop seeing them.`}>
                  {publish.isPending ? "Updating…" : "Unpublish week"}
                </ConfirmButton>
              )}
            <button disabled={weekBusy} onClick={() => { dismissCopyReport(); copy.mutate(); }}>{copy.isPending ? "Copying…" : "Copy previous week"}</button>
            <ConfirmButton className="danger" disabled={weekBusy || startingThisWeek === 0} destructive title="Clear this week?" confirmLabel="Delete shifts"
                           description={`All ${startingThisWeek} shift(s) that start this week will be deleted. This cannot be undone.`}
                           onConfirm={() => clear.mutate()}>
              {clear.isPending ? "Clearing…" : "Clear week"}
            </ConfirmButton>
            <button className="primary" aria-expanded={autoOpen} onClick={() => { setAutoOpen(!autoOpen); setResult(null); }}>Auto-schedule</button>
          </div>
        )}
      </div>
      {loadError && (
        <div className="card load-error" role="alert">
          <p className="error">Couldn't load the schedule: {loadError.message}</p>
          <button onClick={() => { void usersQ.refetch(); void shiftsQ.refetch(); }}>Try again</button>
        </div>
      )}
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
          {result && (
            <div>
              <p>Created {result.created.length} shift(s) as drafts. Publish the week when it's ready for employees.</p>
              {result.uncovered.length > 0 && <><strong>Not covered:</strong><ul>{result.uncovered.map((m) => <li key={m}>{m}</li>)}</ul></>}
              {result.skipped.length > 0 && <><strong>Skipped:</strong><ul>{result.skipped.map((m) => <li key={m}>{m}</li>)}</ul></>}
            </div>
          )}
        </div>
      )}
      <div className="grid-wrap" aria-busy={shiftsQ.isFetching} style={shiftsQ.isPlaceholderData ? { opacity: 0.55 } : undefined}>
        <table className="week">
          <caption className="sr-only">Weekly schedule, {days[0].toLocaleDateString()} to {days[6].toLocaleDateString()}</caption>
          <thead>
            <tr>
              <th scope="col">Employee</th>
              {days.map((d) => (
                <th scope="col" key={+d} className={sameDay(d, new Date()) ? "today" : ""}>
                  {d.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })}
                </th>
              ))}
              <th scope="col">Hours</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id}>
                <th scope="row" className="rowhead">{u.name}</th>
                {days.map((d, di) => (
                  <td key={+d} data-label={d.toLocaleDateString([], { weekday: "long" })} className={isManager ? "clickable" : ""}
                      onClick={() => isManager && setDialog({ employeeId: u.id, date: d })}>
                    {(cells.get(segmentKey(u.id, di)) ?? []).map((seg) => {
                      const s = seg.shift;
                      const warnings = s.warnings ?? [];
                      const label = `${u.name}, ${longDay(d)}, ${hm(s.start)} to ${hm(s.end)}${s.position ? `, ${s.position}` : ""}`;
                      const open = () => openShift(u, seg);
                      return (
                        <div key={`${s.id}-${di}`} className={"shift" + (warnings.length ? " flagged" : "") + (isManager && !s.published ? " draft" : "")} title={[s.position, ...warnings].filter(Boolean).join("\n")}
                             {...(isManager ? { role: "button", tabIndex: 0, "aria-label": `Edit shift: ${label}${s.published ? "" : ", draft, not visible to employees"}`, onKeyDown: onActivate(open) } : {})}
                             onClick={(e) => { e.stopPropagation(); if (isManager) open(); }}>
                          {hm(s.start)}–{hm(s.end)}
                          {(seg.fromPrev || seg.toNext) && <small>{seg.fromPrev ? "from previous day" : "continues next day"}</small>}
                          {s.position && <small>{s.position}</small>}
                          {isManager && !s.published && <small className="draft-tag">Draft</small>}
                          {warnings.length > 0 && <span className="sr-only">Warnings: {warnings.join(". ")}</span>}
                          <span className="track" aria-hidden="true"><i style={{ left: `${dayFrac(seg.start, d) * 100}%`, width: `${Math.max(2, dayFrac(seg.end, seg.start) * 100)}%` }} /></span>
                        </div>
                      );
                    })}
                    {isManager && <button type="button" className="cell-add" aria-label={`Add shift for ${u.name} on ${longDay(d)}`}
                                          onClick={(e) => { e.stopPropagation(); setDialog({ employeeId: u.id, date: d }); }}>+</button>}
                  </td>
                ))}
                <td className="hours" data-label="Hours">{(hours.get(u.id) ?? 0).toFixed(1)}</td>
              </tr>
            ))}
            {rows.length === 0 && !loadError && !usersQ.isPending && <tr><td colSpan={9} className="center empty-row">No employees yet. A manager can add people under Employees.</td></tr>}
          </tbody>
        </table>
      </div>
      {dialog && <ShiftDialog state={dialog} users={users.filter((u) => u.is_active || u.id === dialog.employeeId)} onClose={() => setDialog(null)} />}
    </div>
  );
}
