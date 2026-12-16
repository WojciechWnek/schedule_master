import { cn } from "cn";
import { daySpans } from "../dates";
import { PillTone } from "./ui/pill";

const FILL: Partial<Record<PillTone, string>> = {
  light: "border-shift-edge bg-shift",
  dark: "border-ink bg-ink",
  orange: "border-signal bg-signal-bg",
};
const TICKS = [0, 6, 12, 18, 24];

/** When a shift runs, drawn on a midnight-to-midnight track. Decorative: the hours are written beside it. */
export default function DayBar({ start, end, tone, className }: { start: string; end: string; tone: PillTone; className?: string }) {
  return (
    <div aria-hidden="true" className={cn("relative h-7 bg-paper", className)}>
      {TICKS.slice(1, -1).map((h) => <span key={h} className="absolute inset-y-0 w-px bg-rule" style={{ left: `${(h / 24) * 100}%` }} />)}
      {daySpans(start, end).map(([from, to]) => (
        <span key={from} className={cn("absolute inset-y-1 border", FILL[tone])} style={{ left: `${from * 100}%`, width: `${(to - from) * 100}%` }} />
      ))}
    </div>
  );
}

/** The hours that the bars under it are read against. */
export function DayScale({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("relative h-5 text-xs text-muted-foreground", className)}>
      {TICKS.map((h) => (
        <span key={h} className={cn("absolute", h === 24 ? "-translate-x-full" : h > 0 && "-translate-x-1/2")} style={{ left: `${(h / 24) * 100}%` }}>
          {String(h).padStart(2, "0")}
        </span>
      ))}
    </div>
  );
}
