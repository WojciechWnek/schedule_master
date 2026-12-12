import { FormEvent, ReactNode, useState } from "react";
import { ShiftType, ShiftTypeInput } from "../api";
import { Button } from "./ui/button";
import TimeInput from "./TimeInput";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "./ui/dialog";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { ErrorText } from "./ui/typography";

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
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>An end time earlier than the start means the shift ends the next day. Shifts already on the calendar don't change.</DialogDescription>
        </DialogHeader>
        <form className="grid gap-3.5" onSubmit={submit}>
          <Label>Name<Input value={form.name} maxLength={60} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Label>
          <Label>Starts<TimeInput value={form.start_time} onChange={(v) => setForm({ ...form, start_time: v })} /></Label>
          <Label>Ends<TimeInput value={form.end_time} onChange={(v) => setForm({ ...form, end_time: v })} /></Label>
          {same && <ErrorText role="alert">Start and end must differ.</ErrorText>}
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
            <Button type="submit" disabled={saving || same || !form.name.trim()}>{saving ? "Saving…" : "Save"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
