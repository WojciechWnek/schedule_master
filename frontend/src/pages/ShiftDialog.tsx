import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useRef, useState } from "react";
import { api, ApiError, Shift, User } from "../api";
import TimeInput from "../components/TimeInput";
import { formatDateTime } from "../dates";
import { useDialog } from "../useDialog";
import { invalidateSchedule } from "../refresh";
import Dropdown from "../components/Dropdown";

export interface DialogState { employeeId: number; date: Date; shift?: Shift }

const pad = (n: number) => String(n).padStart(2, "0");
// Date ("YYYY-MM-DD") and 24-hour time ("HH:MM") fields in the viewer's local time; <input type="datetime-local"> would show AM/PM on some locales.
const dateOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const timeOf = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const at = (date: string, time: string) => new Date(`${date}T${time}`);

export default function ShiftDialog({ state, users, onClose }: { state: DialogState; users: User[]; onClose: () => void }) {
  const qc = useQueryClient();
  const { shift, date } = state;
  const [employeeId, setEmployeeId] = useState(state.employeeId);
  const first = shift ? new Date(shift.start) : new Date(date.getFullYear(), date.getMonth(), date.getDate(), 9);
  const last = shift ? new Date(shift.end) : new Date(date.getFullYear(), date.getMonth(), date.getDate(), 17);
  const [startDate, setStartDate] = useState(dateOf(first));
  const [startTime, setStartTime] = useState(timeOf(first));
  const [endDate, setEndDate] = useState(dateOf(last));
  const [endTime, setEndTime] = useState(timeOf(last));
  const [position, setPosition] = useState(shift?.position ?? "");
  const [error, setError] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const dialogRef = useRef<HTMLFormElement & HTMLDivElement>(null);
  useDialog(dialogRef, onClose, warnings.length > 0);
  const pressedBackdrop = useRef(false);

  const done = (s?: Shift) => {
    invalidateSchedule(qc);
    if (s?.warnings.length) setWarnings(s.warnings); else onClose();
  };
  const onError = (e: unknown) => {
    const err = e as ApiError;
    const c = (err.detail as { conflicting_shift?: Shift } | undefined)?.conflicting_shift;
    setError(c
      ? `${err.message}: ${formatDateTime(c.start)} – ${formatDateTime(c.end)}`
      : err.message);
  };

  const save = useMutation({
    mutationFn: () => {
      const body = { employee_id: employeeId, start: at(startDate, startTime).toISOString(), end: at(endDate, endTime).toISOString(), position };
      return shift ? api.updateShift(shift.id, body) : api.createShift(body);
    },
    onSuccess: done,
    onError,
  });
  const remove = useMutation({ mutationFn: () => api.deleteShift(shift!.id), onSuccess: () => done(), onError });
  const busy = save.isPending || remove.isPending;

  const submit = (e: FormEvent) => { e.preventDefault(); setError(""); save.mutate(); };

  if (warnings.length) {
    return (
      <div className="backdrop"><div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="shift-dialog-title" ref={dialogRef}>
        <h3 id="shift-dialog-title">Shift saved, with warnings</h3>
        <ul>{warnings.map((w) => <li key={w} className="warn">{w}</li>)}</ul>
        <div className="actions"><button className="primary" onClick={onClose}>Close</button></div>
      </div></div>
    );
  }

  return (
    // Close only for a click that also started on the backdrop: the click that dismisses an open Dropdown list did not.
    <div className="backdrop" onPointerDown={(e) => { pressedBackdrop.current = e.target === e.currentTarget; }}
         onClick={() => { if (pressedBackdrop.current) onClose(); pressedBackdrop.current = false; }}>
      <form className="dialog" role="dialog" aria-modal="true" aria-labelledby="shift-dialog-title" ref={dialogRef} onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h3 id="shift-dialog-title">{shift ? "Edit shift" : "New shift"}</h3>
        <label>Employee
          <Dropdown value={String(employeeId)} onChange={(v) => setEmployeeId(+v)}
                    options={users.map((u) => ({ value: String(u.id), label: u.is_active ? u.name : `${u.name} (inactive)` }))} />
        </label>
        <div className="when">
          <label>Start date<input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required /></label>
          <label>Start time<TimeInput value={startTime} onChange={setStartTime} /></label>
          <label>End date<input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required /></label>
          <label>End time<TimeInput value={endTime} onChange={setEndTime} /></label>
        </div>
        <label>Position or note<input value={position} maxLength={120} onChange={(e) => setPosition(e.target.value)} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          {shift && <button type="button" className="danger" disabled={busy} onClick={() => remove.mutate()}>{remove.isPending ? "Deleting…" : "Delete"}</button>}
          <span className="spacer" />
          <button type="button" onClick={onClose}>Cancel</button>
          <button className="primary" disabled={busy}>{save.isPending ? "Saving…" : "Save"}</button>
        </div>
      </form>
    </div>
  );
}
