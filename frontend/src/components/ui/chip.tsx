import { cn } from "cn"

/** The look shared by everything that is a choice in a form: days, shifts and the locations picked in a dropdown. */
export const CHIP = "inline-flex max-w-full items-center gap-2 rounded-full border border-ink px-3.5 py-2 text-base"
export const CHIP_SMALL = "px-3 py-1.5 text-sm"
/** A chip that is on. */
export const CHIP_ON = "bg-ink text-sheet"

/** A radio button or checkbox drawn as a toggle pill. */
function Chip({ children, className, small, ...input }: React.ComponentProps<"input"> & { small?: boolean }) {
  return (
    <label className={cn(CHIP, "bg-background text-foreground has-checked:bg-ink has-checked:text-sheet has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring", small && CHIP_SMALL, className)}>
      <input className="absolute size-0 opacity-0" {...input} /> {children}
    </label>
  )
}

export { Chip }
