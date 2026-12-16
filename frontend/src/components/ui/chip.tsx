import { cn } from "cn"

// A tinted chip keeps its colour when selected, so selection is shown by an outline instead.
const TONES = {
  preferred: "border-preferred-edge bg-preferred has-checked:border-ink has-checked:bg-preferred has-checked:text-foreground has-checked:ring-2 has-checked:ring-ink",
  assigned: "border-assigned-edge bg-assigned has-checked:border-ink has-checked:bg-assigned has-checked:text-foreground has-checked:ring-2 has-checked:ring-ink",
}

export type ChipTone = keyof typeof TONES

/** A radio button or checkbox drawn as a toggle chip. */
function Chip({ children, className, small, tone, ...input }: React.ComponentProps<"input"> & { small?: boolean; tone?: ChipTone }) {
  return (
    <label className={cn("inline-flex items-center gap-2 border border-ink bg-background px-3.5 py-2 text-base text-foreground has-checked:bg-ink has-checked:text-sheet has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring", small && "px-3 py-1.5 text-sm", tone && TONES[tone], className)}>
      <input className="absolute size-0 opacity-0" {...input} /> {children}
    </label>
  )
}

export { Chip }
