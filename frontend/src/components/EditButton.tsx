import { Pencil } from "lucide-react";
import { ComponentPropsWithoutRef, forwardRef } from "react";
import IconButton from "./IconButton";

type Props = Omit<ComponentPropsWithoutRef<typeof IconButton>, "tooltip" | "children"> & { label: string; tooltip?: string };

/** The pencil on a list row. `label` names what it edits, for screen readers. */
const EditButton = forwardRef<HTMLButtonElement, Props>(({ label, tooltip = "Edit", ...props }, ref) => (
  <IconButton ref={ref} tooltip={tooltip} aria-label={label} {...props}><Pencil aria-hidden="true" /></IconButton>
));
EditButton.displayName = "EditButton";

export default EditButton;
