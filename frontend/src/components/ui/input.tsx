import * as React from "react"
import { cn } from "cn"

const Input = React.forwardRef<HTMLInputElement, React.ComponentPropsWithoutRef<"input">>(({ className, ...props }, ref) => (
  <input ref={ref} className={cn("rounded-md border border-input bg-background px-3 py-2 text-base text-foreground disabled:opacity-50", className)} {...props} />
))
Input.displayName = "Input"

export { Input }
