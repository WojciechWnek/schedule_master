import { ReactNode, useState } from "react";
import { TextField } from "./Field";
import FormDialog from "./FormDialog";

/** A dialog asking for one name, to add something or rename it. */
export default function NameDialog({ title, name = "", trigger, onSave }: {
  title: string;
  name?: string; // the current one, when renaming
  trigger: ReactNode;
  /** Gets the trimmed name. Return a promise to keep the dialog open until it resolves. */
  onSave: (name: string) => unknown;
}) {
  const [value, setValue] = useState(name);
  const next = value.trim();
  return (
    <FormDialog trigger={trigger} title={title} onOpen={() => setValue(name)} onSubmit={() => onSave(next)} disabled={!next}>
      <TextField label="Name" value={value} maxLength={120} onValueChange={setValue} required />
    </FormDialog>
  );
}
