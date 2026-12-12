import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useState } from "react";
import { api, ApiError, Shift, User } from "../api";
import TimeInput from "../components/TimeInput";
import { formatDateTime } from "../dates";
import { invalidateSchedule } from "../refresh";
import Dropdown from "../components/Dropdown";
import { Button } from "../components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { ErrorText } from "../components/ui/typography";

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
  // The dialog has no trigger of its own, so remember what opened it and hand focus back there.
  const [opener] = useState(() => document.activeElement as HTMLElement | null);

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

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent showCloseButton={false} aria-describedby={undefined} className="sm:max-w-[400px]"
                     // the warnings have to be acknowledged, so a stray click outside doesn't dismiss them
                     onInteractOutside={(e) => { if (warnings.length) e.preventDefault(); }}
                     onCloseAutoFocus={(e) => { e.preventDefault(); opener?.focus(); }}>
        <DialogHeader>
          <DialogTitle>{warnings.length ? "Shift saved, with warnings" : shift ? "Edit shift" : "New shift"}</DialogTitle>
        </DialogHeader>
        {warnings.length ? (
          <>
            <ul className="list-disc pl-5">{warnings.map((w) => <li key={w} className="text-destructive">{w}</li>)}</ul>
            <div><Button autoFocus onClick={onClose}>Close</Button></div>
          </>
        ) : (
          <form className="grid gap-3.5" onSubmit={submit}>
            <Label>Employee
              <Dropdown value={String(employeeId)} onChange={(v) => setEmployeeId(+v)}
                        options={users.map((u) => ({ value: String(u.id), label: u.is_active ? u.name : `${u.name} (inactive)` }))} />
            </Label>
            <div className="grid grid-cols-2 gap-3.5">
              <Label>Start date<Input type="date" className="w-full min-w-0" value={startDate} onChange={(e) => setStartDate(e.target.value)} required /></Label>
              <Label>Start time<TimeInput value={startTime} onChange={setStartTime} /></Label>
              <Label>End date<Input type="date" className="w-full min-w-0" value={endDate} onChange={(e) => setEndDate(e.target.value)} required /></Label>
              <Label>End time<TimeInput value={endTime} onChange={setEndTime} /></Label>
            </div>
            <Label>Position or note<Input value={position} maxLength={120} onChange={(e) => setPosition(e.target.value)} /></Label>
            {error && <ErrorText role="alert">{error}</ErrorText>}
            <div className="flex items-center gap-2">
              {shift && <Button type="button" variant="danger" disabled={busy} onClick={() => remove.mutate()}>{remove.isPending ? "Deleting…" : "Delete"}</Button>}
              <span className="flex-1" />
              <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
              <Button disabled={busy}>{save.isPending ? "Saving…" : "Save"}</Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
