import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useRef, useState } from "react";
import { api, ApiError, Shift, User } from "../api";
import { useDialog } from "../useDialog";

export interface DialogState { employeeId: number; date: Date; shift?: Shift }

const pad = (n: number) => String(n).padStart(2, "0");
// Value for <input type="datetime-local"> in the viewer's local time.
const toLocalInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

export default function ShiftDialog({ state, users, onClose }: { state: DialogState; users: User[]; onClose: () => void }) {
  const qc = useQueryClient();
  const { shift, date } = state;
  const [employeeId, setEmployeeId] = useState(state.employeeId);
  const [start, setStart] = useState(shift ? toLocalInput(new Date(shift.start)) : toLocalInput(new Date(date.getFullYear(), date.getMonth(), date.getDate(), 9)));
  const [end, setEnd] = useState(shift ? toLocalInput(new Date(shift.end)) : toLocalInput(new Date(date.getFullYear(), date.getMonth(), date.getDate(), 17)));
  const [position, setPosition] = useState(shift?.position ?? "");
  const [error, setError] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const dialogRef = useRef<HTMLFormElement & HTMLDivElement>(null);
  useDialog(dialogRef, onClose, warnings.length > 0);

  const done = (s?: Shift) => {
    qc.invalidateQueries({ queryKey: ["shifts"] });
    if (s?.warnings.length) setWarnings(s.warnings); else onClose();
  };
  const onError = (e: unknown) => {
    const err = e as ApiError;
    const c = (err.detail as { conflicting_shift?: Shift } | undefined)?.conflicting_shift;
    setError(c
      ? `${err.message}: ${new Date(c.start).toLocaleString()} – ${new Date(c.end).toLocaleString()}`
      : err.message);
  };

  const save = useMutation({
    mutationFn: () => {
      const body = { employee_id: employeeId, start: new Date(start).toISOString(), end: new Date(end).toISOString(), position };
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
    <div className="backdrop" onClick={onClose}>
      <form className="dialog" role="dialog" aria-modal="true" aria-labelledby="shift-dialog-title" ref={dialogRef} onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h3 id="shift-dialog-title">{shift ? "Edit shift" : "New shift"}</h3>
        <label>Employee
          <select value={employeeId} onChange={(e) => setEmployeeId(+e.target.value)}>
            {users.map((u) => <option key={u.id} value={u.id}>{u.name}{u.is_active ? "" : " (inactive)"}</option>)}
          </select>
        </label>
        <label>Start<input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} required /></label>
        <label>End<input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} required /></label>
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
