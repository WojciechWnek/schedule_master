import { FormEvent, useState } from "react";
import { Role } from "../api";
import { Button } from "./ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "./ui/dialog";
import Dropdown from "./Dropdown";
import { Input } from "./ui/input";
import { Label } from "./ui/label";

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
      <DialogTrigger asChild><Button type="button">Add person</Button></DialogTrigger>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Add person</DialogTitle>
          <DialogDescription>They can sign in with this email and password, and change the password on their Account page.</DialogDescription>
        </DialogHeader>
        <form className="grid gap-3.5" onSubmit={submit}>
          <Label>Name<Input autoComplete="off" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Label>
          <Label>Email<Input type="email" autoComplete="off" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></Label>
          <Label>Password (min 8 characters)<Input type="password" autoComplete="new-password" minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required /></Label>
          <Label>Role
            <Dropdown value={form.role} onChange={(v) => setForm({ ...form, role: v as Role })}
                      options={[{ value: "employee", label: "Employee" }, { value: "manager", label: "Manager" }]} />
          </Label>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
            <Button type="submit" disabled={saving}>{saving ? "Adding…" : "Add person"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
