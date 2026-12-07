import { FormEvent, ReactNode, useState } from "react";
import { ShiftType, ShiftTypeInput } from "../api";
import { Button } from "./ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "./ui/dialog";

interface Props {
  title: string;
  shiftType?: ShiftType; // absent when adding
  /** Resolve to close the dialog; reject to keep it open (the caller reports the error). */
  onSave: (input: ShiftTypeInput) => Promise<unknown>;
  children: ReactNode; // the trigger button
}

export default function ShiftTypeDialog({ title, shiftType, onSave, children }: Props) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<ShiftTypeInput>({ name: "", start_time: "", end_time: "" });
  const [saving, setSaving] = useState(false);
  const onOpenChange = (next: boolean) => {
    if (next) setForm({ name: shiftType?.name ?? "", start_time: shiftType?.start_time ?? "09:00", end_time: shiftType?.end_time ?? "17:00" });
    setOpen(next);
  };
  const same = form.start_time === form.end_time;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try { await onSave(form); setOpen(false); }
    catch { /* already reported; keep the dialog open to fix it */ }
    finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle className="m-0">{title}</DialogTitle>
          <DialogDescription className="m-0">An end time earlier than the start means the shift ends the next day. Shifts already on the calendar don't change.</DialogDescription>
        </DialogHeader>
        <form className="defaults-form" onSubmit={submit}>
          <label>Name<input value={form.name} maxLength={60} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
          <label>Starts<input type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} required /></label>
          <label>Ends<input type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} required /></label>
          {same && <p className="error" role="alert">Start and end must differ.</p>}
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
            <Button type="submit" disabled={saving || same || !form.name.trim()}>{saving ? "Saving…" : "Save"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
