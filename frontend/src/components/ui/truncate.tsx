import { cn } from "cn"

/**
 * A name that may be long: one line, cut off with an ellipsis, the whole of it on hover. Give it a max width wherever
 * the layout doesn't already limit it (table cells, pills, chips).
 */
function Truncate({ className, children, ...props }: React.ComponentProps<"span">) {
  return <span title={typeof children === "string" ? children : undefined} className={cn("block min-w-0 truncate", className)} {...props}>{children}</span>
}

export { Truncate }
