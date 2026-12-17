import * as React from "react"
import { cn } from "cn"

/** A form field: the caption with its control stacked under it. */
function Label({ className, ...props }: React.ComponentProps<"label">) {
  return <label className={cn("grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1 text-sm text-muted-foreground", className)} {...props} />
}

export { Label }
