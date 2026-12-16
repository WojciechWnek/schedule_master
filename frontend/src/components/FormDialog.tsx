import { ComponentPropsWithoutRef, FormEvent, ReactNode, useState } from "react";
import Modal, { DialogActions } from "./Modal";
import { Button } from "./ui/button";

type Props = Pick<ComponentPropsWithoutRef<typeof Modal>, "trigger" | "title" | "description" | "scroll" | "className"> & {
  /** Called as the dialog opens: fill the form afresh. */
  onOpen: () => void;
  /** Return a promise to keep the dialog open until it resolves; if it rejects, it stays open (the caller reports the error). */
  onSubmit: () => unknown;
  submitLabel?: string;
  busyLabel?: string;
  disabled?: boolean;
  start?: ReactNode; // an extra button, on the left of the button row
  children: ReactNode; // the fields
};

/** A dialog holding a form with Cancel and submit. */
export default function FormDialog({ onOpen, onSubmit, submitLabel = "Save", busyLabel = "Saving…", disabled, start, children, ...modal }: Props) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const onOpenChange = (next: boolean) => { if (next) onOpen(); setOpen(next); };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try { await onSubmit(); setOpen(false); }
    catch { /* already reported; keep the dialog open to fix it */ }
    finally { setSaving(false); }
  };

  return (
    <Modal {...modal} open={open} onOpenChange={onOpenChange}>
      <form className="grid gap-3.5" onSubmit={submit}>
        {children}
        <DialogActions start={start}>
          <Button type="submit" disabled={saving || disabled}>{saving ? busyLabel : submitLabel}</Button>
        </DialogActions>
      </form>
    </Modal>
  );
}
