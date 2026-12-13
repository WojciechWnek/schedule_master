import { cn } from "cn"

function Title({ className, ...props }: React.ComponentProps<"h1">) {
  return <h1 className={cn("text-[clamp(30px,5vw,44px)]/[1.1] font-bold tracking-tight", className)} {...props} />
}

function Heading({ className, ...props }: React.ComponentProps<"h2">) {
  return <h2 className={cn("mt-10 mb-3 text-[22px]/[1.1] font-bold tracking-tight", className)} {...props} />
}

function Note({ className, ...props }: React.ComponentProps<"p">) {
  return <p className={cn("text-sm text-muted-foreground", className)} {...props} />
}

function Loading({ className, ...props }: React.ComponentProps<"p">) {
  return <Note role="status" className={className} {...props}>Loading…</Note>
}

function ErrorText({ className, ...props }: React.ComponentProps<"p">) {
  return <p className={cn("font-medium text-destructive", className)} {...props} />
}

export { Title, Heading, Note, Loading, ErrorText }
