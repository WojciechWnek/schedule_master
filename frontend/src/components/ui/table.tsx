import { cn } from "cn"

/** The table scrolls sideways on narrow screens. Never give a cell flex/grid: wrap its content in a div instead. */
function Table({ className, wrapClassName, ...props }: React.ComponentProps<"table"> & { wrapClassName?: string }) {
  return (
    <div className={cn("overflow-x-auto", wrapClassName)}>
      <table className={cn("w-full border-collapse", className)} {...props} />
    </div>
  )
}

/** A column header; with scope="row" it reads as the row's name. */
function Th({ className, scope, ...props }: React.ComponentProps<"th">) {
  return (
    <th scope={scope} className={cn("border-b px-2 py-2.5 text-left", scope === "row" ? "font-bold" : "text-sm font-medium text-muted-foreground", className)} {...props} />
  )
}

function Td({ className, ...props }: React.ComponentProps<"td">) {
  return <td className={cn("border-b px-2 py-2.5 text-left", className)} {...props} />
}

export { Table, Th, Td }
