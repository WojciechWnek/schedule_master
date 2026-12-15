import { cn } from "cn";
import { ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";

/** A small mark (dot, exclamation mark) that explains itself on hover or keyboard focus. */
export default function Hint({ label, className, children }: { label: string; className?: string; children?: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild><span className={cn("inline-flex flex-none cursor-default rounded-full", className)} role="img" aria-label={label} tabIndex={0}>{children}</span></TooltipTrigger>
      <TooltipContent sideOffset={4} className="whitespace-pre-line">{label}</TooltipContent>
    </Tooltip>
  );
}
