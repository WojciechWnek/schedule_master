import { FormEvent, useState } from "react";
import { Role } from "../api";
import { Button } from "./ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "./ui/dialog";
import Dropdown from "./Dropdown";

export interface NewPerson { name: string; email: string; password: string; role: Role }
const EMPTY: NewPerson = { name: "", email: "", password: "", role: "employee" };

/** "Add person" button that opens the form in a dialog. */
export default function AddPersonDialog({ onSave }: {
  /** Resolve to close the dialog; reject to keep it open (the caller reports the error). */
  onSave: (person: NewPerson) => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<NewPerson>(EMPTY);
  const [saving, setSaving] = useState(false);
  const onOpenChange = (next: boolean) => { if (next) setForm(EMPTY); setOpen(next); };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try { await onSave(form); setOpen(false); }
    catch { /* already reported; keep the dialog open to fix it */ }
    finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild><button type="button" className="primary">Add person</button></DialogTrigger>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle className="m-0">Add person</DialogTitle>
          <DialogDescription className="m-0">They can sign in with this email and password, and change the password on their Account page.</DialogDescription>
        </DialogHeader>
        <form className="defaults-form" onSubmit={submit}>
          <label>Name<input autoComplete="off" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
          <label>Email<input type="email" autoComplete="off" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></label>
          <label>Password (min 8 characters)<input type="password" autoComplete="new-password" minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required /></label>
          <label>Role
            <Dropdown value={form.role} onChange={(v) => setForm({ ...form, role: v as Role })}
                      options={[{ value: "employee", label: "Employee" }, { value: "manager", label: "Manager" }]} />
          </label>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
            <Button type="submit" disabled={saving}>{saving ? "Adding…" : "Add person"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
