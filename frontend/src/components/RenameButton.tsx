import EditButton from "./EditButton";
import NameDialog from "./NameDialog";

/** Rename (pencil) button opening a small form. onRename only fires for a non-blank name that actually changed. */
export default function RenameButton({ title, name, onRename }: { title: string; name: string; onRename: (name: string) => void }) {
  return <NameDialog title={title} name={name} trigger={<EditButton tooltip="Rename" label={`Rename ${name}`} />}
                     onSave={(next) => { if (next !== name) onRename(next); }} />;
}
