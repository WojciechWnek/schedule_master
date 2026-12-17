import { cn } from "cn"

/** A radio button or checkbox drawn as a toggle pill. */
function Chip({ children, className, small, ...input }: React.ComponentProps<"input"> & { small?: boolean }) {
  return (
    <label className={cn("inline-flex max-w-full items-center gap-2 rounded-full border border-ink bg-background px-3.5 py-2 text-base text-foreground has-checked:bg-ink has-checked:text-sheet has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring", small && "px-3 py-1.5 text-sm", className)}>
      <input className="absolute size-0 opacity-0" {...input} /> {children}
    </label>
  )
}

export { Chip }
