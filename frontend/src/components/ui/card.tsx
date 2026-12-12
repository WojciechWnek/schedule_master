import { cn } from "cn"

/** A bordered panel. Use the class string for elements other than a div (forms). */
const card = "border border-ink bg-background p-6 phone:p-4"

function Card({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn(card, className)} {...props} />
}

export { Card, card }
