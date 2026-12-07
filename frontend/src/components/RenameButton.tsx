import { Pencil } from "lucide-react";
import { FormEvent, useState } from "react";
import IconButton from "./IconButton";
import { Button } from "./ui/button";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "./ui/dialog";

/** Rename (pencil) button opening a small form. onRename only fires for a non-blank name that actually changed. */
export default function RenameButton({ title, name, onRename }: { title: string; name: string; onRename: (name: string) => void }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(name);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next = value.trim();
    if (!next) return;
    if (next !== name) onRename(next);
    setOpen(false);
  };
  return (
    <Dialog open={open} onOpenChange={(o) => { if (o) setValue(name); setOpen(o); }}>
      <DialogTrigger asChild>
        <IconButton tooltip="Rename" aria-label={`Rename ${name}`}><Pencil aria-hidden="true" /></IconButton>
      </DialogTrigger>
      <DialogContent showCloseButton={false} aria-describedby={undefined}>
        <DialogHeader><DialogTitle className="m-0">{title}</DialogTitle></DialogHeader>
        <form className="grid gap-4" onSubmit={submit}>
          <label>Name<input value={value} maxLength={120} onChange={(e) => setValue(e.target.value)} required /></label>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
            <Button type="submit">Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
