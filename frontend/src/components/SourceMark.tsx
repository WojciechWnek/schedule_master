import { User, UserCog } from "lucide-react";

export type Source = "preferred" | "manager";

/** A small icon on a choice in a form, saying whose it is. `label` is read out in place of the icon. */
export default function SourceMark({ source, label }: { source: Source; label: string }) {
  const Icon = source === "preferred" ? User : UserCog;
  return (
    <span className="inline-flex" title={label}>
      <Icon className="size-3.5" aria-hidden="true" />
      <span className="sr-only">({label})</span>
    </span>
  );
}
