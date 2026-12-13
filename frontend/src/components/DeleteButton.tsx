import { Trash2 } from "lucide-react";
import { ReactNode } from "react";
import ConfirmButton from "./ConfirmButton";

/** The bin on a list row; asks first. */
export default function DeleteButton({ name, description, disabled, onConfirm }: { name: string; description: ReactNode; disabled?: boolean; onConfirm: () => void }) {
  return (
    <ConfirmButton tooltip="Delete" variant="danger" destructive disabled={disabled} aria-label={`Delete ${name}`} title={`Delete ${name}?`} confirmLabel="Delete"
                   description={description} onConfirm={onConfirm}>
      <Trash2 aria-hidden="true" />
    </ConfirmButton>
  );
}
