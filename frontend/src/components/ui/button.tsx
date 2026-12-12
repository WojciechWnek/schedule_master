import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md border whitespace-nowrap transition-[transform,background-color] duration-100 active:translate-y-px disabled:cursor-default disabled:opacity-50 motion-reduce:transition-none [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "border-primary bg-primary text-primary-foreground hover:bg-primary-hover",
        outline: "border-input bg-background text-foreground hover:bg-accent",
        /* quiet destructive trigger; "destructive" is the solid button that confirms */
        danger: "border-signal bg-transparent text-signal hover:bg-signal-bg",
        destructive: "border-destructive bg-destructive text-white hover:bg-destructive/90",
      },
      size: {
        default: "px-3 py-2",
        lg: "px-[22px] py-2.5",
        icon: "p-2 [&_svg]:size-[18px]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

// forwardRef: Radix triggers hand their child a ref, which React 18 function components drop.
const Button = React.forwardRef<
  HTMLButtonElement,
  React.ComponentPropsWithoutRef<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }
>(({ className, variant = "default", size = "default", asChild = false, ...props }, ref) => {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      ref={ref}
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
})
Button.displayName = "Button"

export { Button, buttonVariants }
