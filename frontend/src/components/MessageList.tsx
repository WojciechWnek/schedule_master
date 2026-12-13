import { cn } from "cn";

/** Bulleted messages (skipped shifts, warnings), with an optional heading. */
export default function MessageList({ title, items, className }: { title?: string; items: string[]; className?: string }) {
  if (!items.length) return null;
  return (
    <>
      {title && <strong>{title}</strong>}
      <ul className={cn("list-disc pl-5", className)}>{items.map((m) => <li key={m}>{m}</li>)}</ul>
    </>
  );
}
