import { Copy } from "lucide-react";
import { toast } from "sonner";
import IconButton from "./IconButton";

/** An id as plain, selectable text with a button that copies it, for finding the record elsewhere (the admin panel's search takes it). */
export default function CopyId({ label, id }: { label: string; id: number }) {
  const copy = () => {
    navigator.clipboard.writeText(String(id)).then(() => toast.success(`${label} ID ${id} copied`), () => toast.error("Couldn't copy the ID"));
  };
  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      <span>{label} ID <span className="font-medium tabular-nums text-ink select-all">{id}</span></span>
      <IconButton tooltip="Copy ID" aria-label={`Copy ${label.toLowerCase()} ID`} className="size-7" onClick={copy}><Copy className="size-3.5" /></IconButton>
    </p>
  );
}
