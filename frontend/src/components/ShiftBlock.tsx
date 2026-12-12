import { cn } from "cn";
import { ComponentPropsWithoutRef } from "react";

type Props = ComponentPropsWithoutRef<"div"> & {
  flagged?: boolean; // over an hour limit
  draft?: boolean; // not published yet
  at: number; // where in the day it starts, percent
  width: number; // how much of the day it covers, percent
};

/** One shift as drawn on the schedule (and on the landing page's sample), with a bar showing where in the day it falls. */
export default function ShiftBlock({ flagged, draft, at, width, className, children, ...props }: Props) {
  return (
    <div data-shift className={cn("relative mb-1 animate-settle border-l-[3px] border-shift-edge bg-shift px-1.5 pt-1 pb-[9px] text-[13px] font-medium motion-reduce:animate-none",
      draft && !flagged && "border border-l-[3px] border-dashed bg-transparent",
      flagged && "border-signal bg-signal-bg after:absolute after:top-[3px] after:right-1.5 after:font-bold after:text-signal after:content-['!']",
      className)} {...props}>
      {children}
      <span className="absolute right-1.5 bottom-[3px] left-1.5 h-[3px] overflow-hidden bg-ink/15" aria-hidden="true">
        <i className="absolute inset-y-0 bg-ink" style={{ left: `${at}%`, width: `${width}%` }} />
      </span>
    </div>
  );
}
