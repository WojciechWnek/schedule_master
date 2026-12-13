import { ReactNode, useState } from "react";
import { ShiftType, ShiftTypeInput } from "../api";
import { TextField } from "./Field";
import FormDialog from "./FormDialog";
import TimeInput from "./TimeInput";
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
  const [form, setForm] = useState<ShiftTypeInput>({ name: "", start_time: "", end_time: "" });
  const set = (change: Partial<ShiftTypeInput>) => setForm((f) => ({ ...f, ...change }));
  const reset = () => setForm({ name: shiftType?.name ?? "", start_time: shiftType?.start_time ?? "09:00", end_time: shiftType?.end_time ?? "17:00" });
  const same = form.start_time === form.end_time;

  return (
    <FormDialog trigger={children} title={title} description="An end time earlier than the start means the shift ends the next day. Shifts already on the calendar don't change."
                onOpen={reset} onSubmit={() => onSave(form)} disabled={same || !form.name.trim()}>
      <TextField label="Name" value={form.name} maxLength={60} onValueChange={(name) => set({ name })} required />
      <Label>Starts<TimeInput value={form.start_time} onChange={(start_time) => set({ start_time })} /></Label>
      <Label>Ends<TimeInput value={form.end_time} onChange={(end_time) => set({ end_time })} /></Label>
      {same && <ErrorText role="alert">Start and end must differ.</ErrorText>}
    </FormDialog>
  );
}
