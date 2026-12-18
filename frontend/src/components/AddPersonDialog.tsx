import { useState } from "react";
import { Role } from "../api";
import { useAuth } from "../auth";
import Dropdown from "./Dropdown";
import { PasswordField, TextField } from "./Field";
import FormDialog from "./FormDialog";
import { Button } from "./ui/button";
import { Label } from "./ui/label";

export interface NewPerson { name: string; email: string; password: string; role: Role }
const EMPTY: NewPerson = { name: "", email: "", password: "", role: "employee" };

/** "Add person" button that opens the form in a dialog. */
export default function AddPersonDialog({ onSave }: {
  /** Resolve to close the dialog; reject to keep it open (the caller reports the error). */
  onSave: (person: NewPerson) => Promise<unknown>;
}) {
  const { user: me } = useAuth();
  const [form, setForm] = useState<NewPerson>(EMPTY);
  const set = (change: Partial<NewPerson>) => setForm((f) => ({ ...f, ...change }));

  return (
    <FormDialog trigger={<Button type="button">Add person</Button>} title="Add person"
                description="They can sign in with this email and password, and change the password on their Account page."
                onOpen={() => setForm(EMPTY)} onSubmit={() => onSave(form)} submitLabel="Add person" busyLabel="Adding…">
      <TextField label="Name" autoComplete="off" value={form.name} onValueChange={(name) => set({ name })} required />
      <TextField label="Email" type="email" autoComplete="off" value={form.email} onValueChange={(email) => set({ email })} required />
      <PasswordField label="Password" isNew value={form.password} onValueChange={(password) => set({ password })} />
      <Label>Role
        <Dropdown value={form.role} onChange={(v) => set({ role: v as Role })}
                  options={[{ value: "employee", label: "Employee" }, { value: "manager", label: "Manager" },
                           ...(me?.role === "admin" ? [{ value: "admin", label: "Admin" }] : [])]} />
      </Label>
    </FormDialog>
  );
}
