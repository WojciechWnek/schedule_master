import { cn } from "cn"

const TONES = {
  plain: "",
  light: "border-shift-edge bg-shift",
  dark: "border-ink bg-ink text-sheet",
  orange: "border-signal bg-signal-bg",
}

export type PillTone = keyof typeof TONES

/** A small read-only tag. */
function Pill({ tone = "plain", className, ...props }: React.ComponentProps<"span"> & { tone?: PillTone }) {
  return <span className={cn("inline-block rounded-full border px-[7px] py-px text-[13px] whitespace-nowrap", TONES[tone], className)} {...props} />
}

export { Pill }
