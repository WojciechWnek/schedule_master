import { useState } from "react";
import EditButton from "./EditButton";
import { TextField } from "./Field";
import FormDialog from "./FormDialog";

/** Rename (pencil) button opening a small form. onRename only fires for a non-blank name that actually changed. */
export default function RenameButton({ title, name, onRename }: { title: string; name: string; onRename: (name: string) => void }) {
  const [value, setValue] = useState(name);
  const next = value.trim();
  return (
    <FormDialog trigger={<EditButton tooltip="Rename" label={`Rename ${name}`} />} title={title}
                onOpen={() => setValue(name)} onSubmit={() => { if (next !== name) onRename(next); }} disabled={!next}>
      <TextField label="Name" value={value} maxLength={120} onValueChange={setValue} required />
    </FormDialog>
  );
}
