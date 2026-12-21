import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useState } from "react";
import { api, ApiError, Shift, User } from "../api";
import CopyId from "../components/CopyId";
import { TextField } from "../components/Field";
import MessageList from "../components/MessageList";
import Modal, { DialogActions } from "../components/Modal";
import TimeInput from "../components/TimeInput";
import { formatDateTime, formatTime, toDateParam } from "../dates";
import { invalidateSchedule } from "../refresh";
import Dropdown from "../components/Dropdown";
import { Button } from "../components/ui/button";
import { Label } from "../components/ui/label";
import { ErrorText } from "../components/ui/typography";

export interface DialogState { employeeId: number; date: Date; shift?: Shift }

// Date ("YYYY-MM-DD") and 24-hour time ("HH:MM") fields in the viewer's local time; <input type="datetime-local"> would show AM/PM on some locales.
const at = (date: string, time: string) => new Date(`${date}T${time}`);

export default function ShiftDialog({ state, users, onClose }: { state: DialogState; users: User[]; onClose: () => void }) {
  const qc = useQueryClient();
  const { shift, date } = state;
  const [employeeId, setEmployeeId] = useState(state.employeeId);
  const first = shift ? new Date(shift.start) : new Date(date.getFullYear(), date.getMonth(), date.getDate(), 9);
  const last = shift ? new Date(shift.end) : new Date(date.getFullYear(), date.getMonth(), date.getDate(), 17);
  const [startDate, setStartDate] = useState(toDateParam(first));
  const [startTime, setStartTime] = useState(formatTime(first));
  const [endDate, setEndDate] = useState(toDateParam(last));
  const [endTime, setEndTime] = useState(formatTime(last));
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
    <Modal open onOpenChange={(open) => { if (!open) onClose(); }} className="sm:max-w-[400px]"
           title={warnings.length ? "Shift saved, with warnings" : shift ? "Edit shift" : "New shift"}
           // the warnings have to be acknowledged, so a stray click outside doesn't dismiss them
           onInteractOutside={(e) => { if (warnings.length) e.preventDefault(); }}
           onCloseAutoFocus={(e) => { e.preventDefault(); opener?.focus(); }}>
      {warnings.length ? (
        <>
          <MessageList items={warnings} className="text-destructive" />
          <div><Button autoFocus onClick={onClose}>Close</Button></div>
        </>
      ) : (
        <form className="grid gap-3.5" onSubmit={submit}>
          {shift && <CopyId label="Shift" id={shift.id} />}
          <Label>Employee
            <Dropdown value={String(employeeId)} onChange={(v) => setEmployeeId(+v)}
                      options={users.map((u) => ({ value: String(u.id), label: u.is_active ? u.name : `${u.name} (inactive)` }))} />
          </Label>
          <div className="grid grid-cols-2 gap-3.5">
            <TextField label="Start date" type="date" className="w-full min-w-0" value={startDate} onValueChange={setStartDate} required />
            <Label>Start time<TimeInput value={startTime} onChange={setStartTime} /></Label>
            <TextField label="End date" type="date" className="w-full min-w-0" value={endDate} onValueChange={setEndDate} required />
            <Label>End time<TimeInput value={endTime} onChange={setEndTime} /></Label>
          </div>
          <TextField label="Position or note" value={position} maxLength={120} onValueChange={setPosition} />
          {error && <ErrorText role="alert">{error}</ErrorText>}
          <DialogActions start={shift && <Button type="button" variant="danger" disabled={busy} onClick={() => remove.mutate()}>{remove.isPending ? "Deleting…" : "Delete"}</Button>}>
            <Button disabled={busy}>{save.isPending ? "Saving…" : "Save"}</Button>
          </DialogActions>
        </form>
      )}
    </Modal>
  );
}
