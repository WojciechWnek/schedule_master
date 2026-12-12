import { ArrowDownAZ, CalendarDays, Clock, ListChecks, LucideIcon } from "lucide-react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DragEvent, KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { api, ApiError, RowOrder, Shift, ShiftInput, User } from "../api";
import { useAuth } from "../auth";
import AutoScheduleDialog from "../components/AutoScheduleDialog";
import ConfirmButton from "../components/ConfirmButton";
import ExportMenu from "../components/ExportMenu";
import Pager from "../components/Pager";
import IconButton from "../components/IconButton";
import { addDays, formatDateTime, formatTime, sameDay, startOfWeek } from "../dates";
import { Limit, parseLimit, parsePage } from "../employees";
import { hoursInWeek, movedShift, parseOrder, scheduleQuery, Segment, segmentKey, segmentsByCell } from "../schedule";
import ShiftDialog, { DialogState } from "./ShiftDialog";
import { invalidateSchedule } from "../refresh";

const ORDERS: { value: RowOrder; label: string; Icon: LucideIcon }[] = [
  { value: "days", label: "Sort by first working day", Icon: CalendarDays },
  { value: "name", label: "Sort alphabetically by name", Icon: ArrowDownAZ },
  { value: "shifts", label: "Sort by number of shifts, highest first", Icon: ListChecks },
  { value: "hours", label: "Sort by hours scheduled, highest first", Icon: Clock },
];
const DAY_MS = 86_400_000;
const dayFrac = (d: Date, dayStart: Date) => (+d - +dayStart) / DAY_MS;
const hm = formatTime;
const longDay = (d: Date) => d.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
/** Enter/Space activate an element that isn't a native button. */
const onActivate = (fn: () => void) => (e: KeyboardEvent) => {
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); fn(); }
};

interface Move { id: number; to: ShiftInput; from: ShiftInput; isUndo?: boolean }

export default function Schedule() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const isManager = user?.role === "manager";
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [dialog, setDialog] = useState<DialogState | null>(null);
  // Order, page and limit live in the URL (?order=&page=&limit=, as the Employees page does with its filters) and are sent to the server,
  // which sorts and pages the rows. A new week or order starts again at page 1.
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const order = parseOrder(params);
  const requestedPage = parsePage(params);
  const limit = parseLimit(params);
  const go = (o: RowOrder, n: number, replace: boolean, l: Limit = limit) => navigate({ search: scheduleQuery(o, n, l) }, { replace });
  const goToPage = (n: number, replace = false) => go(order, n, replace);
  const setOrder = (o: RowOrder) => go(o, 1, true);
  const setLimit = (l: Limit) => go(order, 1, true, l);
  // A bare or partial URL is completed, so page and limit are always visible in it.
  useEffect(() => {
    if (params.get("page") !== String(requestedPage) || params.get("limit") !== String(limit)) go(order, requestedPage, true);
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps
  // The copy report doesn't time out, so remember it to close it once it no longer describes what's on screen. A new
  // id each time: sonner swallows a toast that reuses the id of one just dismissed.
  const copyReport = useRef<string | number>();
  const dismissCopyReport = useCallback(() => { if (copyReport.current !== undefined) toast.dismiss(copyReport.current); }, []);
  useEffect(() => dismissCopyReport, [dismissCopyReport]); // on leaving the page
  const copy = useMutation({
    mutationFn: () => api.copyWeek(addDays(weekStart, -7), weekStart),
    onSuccess: (r) => {
      invalidateSchedule(qc);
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
    onSuccess: (r) => { toast.success(`Deleted ${r.deleted} shift(s).`); invalidateSchedule(qc); },
    onError: (e: Error) => toast.error(`Couldn't clear the week: ${e.message}`),
  });
  const publish = useMutation({
    mutationFn: (published: boolean) => api.publishWeek(weekStart, published),
    onSuccess: (r, published) => {
      toast.success(published ? `Published ${r.changed} shift(s). Employees can see them now.` : `Moved ${r.changed} shift(s) back to draft. Employees can't see them.`);
      invalidateSchedule(qc);
    },
    onError: (e: Error) => toast.error(`Couldn't update the week: ${e.message}`),
  });
  const exportWeek = useMutation({
    mutationFn: (kind: "csv" | "ics") => api.exportShifts(kind, weekStart, addDays(weekStart, 7)),
    onError: (e: Error) => toast.error(`Couldn't export: ${e.message}`),
  });
  // Drag and drop (managers): the shift being dragged, and the cell it is currently over. The dragged shift is a ref,
  // not state, so cells accept it from the very first drag event instead of only after a re-render.
  const dragged = useRef<{ shift: Shift; dayIndex: number } | null>(null);
  const [dropCell, setDropCell] = useState<string | null>(null);
  const undoToast = useRef<string | number>();
  const dismissUndo = () => { if (undoToast.current !== undefined) toast.dismiss(undoToast.current); };
  const move = useMutation({
    mutationFn: (m: Move) => api.updateShift(m.id, m.to),
    // Show the shift in its new place straight away; put it back if the server refuses.
    onMutate: async (m) => {
      dismissUndo(); // an older Undo would now restore the wrong state
      await qc.cancelQueries({ queryKey: ["shifts"] });
      const key = ["shifts", weekStart.toISOString()];
      const before = qc.getQueryData<Shift[]>(key);
      qc.setQueryData<Shift[]>(key, (list) => list?.map((s) => (s.id === m.id ? { ...s, ...m.to } : s)));
      return { key, before };
    },
    onSuccess: (saved, m) => {
      if (m.isUndo) { toast.success("Move undone."); return; }
      const options = { duration: 8000, action: { label: "Undo", onClick: () => move.mutate({ id: m.id, to: m.from, from: m.to, isUndo: true }) } };
      undoToast.current = saved.warnings.length
        ? toast.warning("Shift moved, with warnings", { ...options, description: saved.warnings.join(". ") })
        : toast.success(saved.published ? "Shift moved. Employees see the change now." : "Draft shift moved.", options);
    },
    onError: (e: Error, _, context) => {
      if (context) qc.setQueryData(context.key, context.before);
      const other = (e as ApiError).detail as { conflicting_shift?: Shift } | undefined;
      const c = other?.conflicting_shift;
      toast.error(`Couldn't move the shift: ${e.message}`, c && { description: `${formatDateTime(c.start)} – ${formatDateTime(c.end)}` });
    },
    onSettled: () => invalidateSchedule(qc),
  });
  const dragOver = (e: DragEvent, u: User, cell: string) => {
    if (!dragged.current || !u.is_active) return; // the server rejects shifts for inactive people
    e.preventDefault(); // "you can drop here"
    e.dataTransfer.dropEffect = "move";
    setDropCell(cell);
  };
  const drop = (e: DragEvent, u: User, dayIndex: number) => {
    const source = dragged.current;
    dragged.current = null;
    setDropCell(null);
    if (!source || !u.is_active) return;
    e.preventDefault();
    const { shift } = source;
    const dayDelta = dayIndex - source.dayIndex;
    if (dayDelta === 0 && u.id === shift.employee_id) return;
    move.mutate({ id: shift.id, to: movedShift(shift, u.id, dayDelta), from: movedShift(shift, shift.employee_id, 0) });
  };
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);
  const weekEnd = addDays(weekStart, 7);
  // Switching weeks closes the previous week's copy report, which no longer describes what's on screen.
  const goToWeek = (d: Date) => { setWeekStart(d); goToPage(1, true); dismissCopyReport(); };

  const rowsQ = useQuery({
    queryKey: ["users", "schedule", order, weekStart.toISOString(), requestedPage, limit],
    queryFn: () => api.scheduleRows(order, weekStart, weekEnd, requestedPage, limit),
    placeholderData: keepPreviousData,
  });
  const usersQ = useQuery({ queryKey: ["users"], queryFn: api.users }); // everyone, for the shift dialog's employee list
  const shiftsQ = useQuery({
    queryKey: ["shifts", weekStart.toISOString()],
    queryFn: () => api.shifts(weekStart, weekEnd),
    placeholderData: keepPreviousData, // keep showing the old week (dimmed) instead of a blank grid while the next one loads
  });
  const users = usersQ.data ?? [];
  const rows: User[] = rowsQ.data?.items ?? [];
  const total = rowsQ.data?.total ?? 0;
  const page = rowsQ.data?.page ?? requestedPage; // the server clamps a page past the end
  const pages = rowsQ.data?.pages ?? 1;
  const shifts = useMemo(() => shiftsQ.data ?? [], [shiftsQ.data]);
  const loadError = rowsQ.error ?? usersQ.error ?? shiftsQ.error;
  // "Clear week" removes shifts that START in the week (same rule the server uses), so that's the number to confirm.
  const startingThis = shifts.filter((s) => +new Date(s.start) >= +weekStart && +new Date(s.start) < +weekEnd);
  const startingThisWeek = startingThis.length;
  const drafts = startingThis.filter((s) => !s.published).length; // only managers receive drafts from the API
  const weekBusy = shiftsQ.isPlaceholderData || copy.isPending || clear.isPending || publish.isPending || move.isPending;
  // Group once per data/week change instead of re-filtering every cell on every render.
  const cells = useMemo(() => segmentsByCell(shifts, days), [shifts, days]);
  const hours = useMemo(() => hoursInWeek(shifts, days), [shifts, days]);

  const openShift = (u: User, seg: Segment) => { dismissUndo(); setDialog({ employeeId: u.id, date: days[seg.dayIndex], shift: seg.shift }); };

  return (
    <div>
      <div className="toolbar">
        <button onClick={() => goToWeek(addDays(weekStart, -7))} aria-label="Previous week">←</button>
        <button onClick={() => goToWeek(startOfWeek(new Date()))}>Today</button>
        <button onClick={() => goToWeek(addDays(weekStart, 7))} aria-label="Next week">→</button>
        <h2 aria-live="polite">{days[0].toLocaleDateString([], { day: "numeric", month: "short" })} – {days[6].toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" })}</h2>
        {/* always rendered, with fixed width, so showing it never shifts the toolbar */}
        <span className="note toolbar-status" role="status">{(shiftsQ.isFetching || rowsQ.isFetching) ? "Loading…" : ""}</span>
        <div className="segmented" role="group" aria-label="Order the rows">
          {ORDERS.map(({ value, label, Icon }) => (
            <IconButton key={value} tooltip={label} aria-label={label} aria-pressed={order === value} onClick={() => setOrder(value)}><Icon aria-hidden="true" /></IconButton>
          ))}
        </div>
        <ExportMenu busy={exportWeek.isPending} onExport={(kind) => exportWeek.mutate(kind)} />
        {isManager && (
          <div className="actions toolbar-row">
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
            <AutoScheduleDialog weekStart={weekStart} />
          </div>
        )}
      </div>
      {loadError && (
        <div className="card load-error" role="alert">
          <p className="error">Couldn't load the schedule: {loadError.message}</p>
          <button onClick={() => { void rowsQ.refetch(); void usersQ.refetch(); void shiftsQ.refetch(); }}>Try again</button>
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
                {days.map((d, di) => {
                  const cell = segmentKey(u.id, di);
                  return (
                  <td key={+d} data-label={d.toLocaleDateString([], { weekday: "long" })}
                      className={(isManager ? "clickable" : "") + (dropCell === cell ? " drop-target" : "")}
                      onClick={() => isManager && setDialog({ employeeId: u.id, date: d })}
                      onDragEnter={(e) => dragOver(e, u, cell)}
                      onDragOver={(e) => dragOver(e, u, cell)}
                      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropCell((c) => (c === cell ? null : c)); }}
                      onDrop={(e) => drop(e, u, di)}>
                    {(cells.get(cell) ?? []).map((seg) => {
                      const s = seg.shift;
                      const warnings = s.warnings ?? [];
                      const label = `${u.name}, ${longDay(d)}, ${hm(s.start)} to ${hm(s.end)}${s.position ? `, ${s.position}` : ""}`;
                      const open = () => openShift(u, seg);
                      return (
                        <div key={`${s.id}-${di}`} className={"shift" + (warnings.length ? " flagged" : "") + (isManager && !s.published ? " draft" : "")} title={[s.position, ...warnings].filter(Boolean).join("\n")}
                             {...(isManager ? { role: "button", tabIndex: 0, "aria-label": `Edit shift: ${label}${s.published ? "" : ", draft, not visible to employees"}`, onKeyDown: onActivate(open) } : {})}
                             draggable={isManager && !weekBusy}
                             onDragStart={(e) => {
                               e.dataTransfer.effectAllowed = "move";
                               e.dataTransfer.setData("text/plain", label); // Firefox won't start a drag without data
                               dragged.current = { shift: s, dayIndex: di };
                             }}
                             onDragEnd={() => { dragged.current = null; setDropCell(null); }}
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
                  );
                })}
                <td className="hours" data-label="Hours">{(hours.get(u.id) ?? 0).toFixed(1)}</td>
              </tr>
            ))}
            {rows.length === 0 && !loadError && !rowsQ.isPending && <tr><td colSpan={9} className="center empty-row">No employees yet. A manager can add people under Employees.</td></tr>}
          </tbody>
        </table>
      </div>
      <Pager label="Schedule pages" page={page} pages={pages} limit={limit} onPage={(n) => goToPage(n)} onLimit={setLimit} summary={`${total} ${total === 1 ? "person" : "people"}`} />
      {dialog && <ShiftDialog state={dialog} users={users.filter((u) => u.is_active || u.id === dialog.employeeId)} onClose={() => setDialog(null)} />}
    </div>
  );
}
