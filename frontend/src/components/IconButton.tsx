import { Tooltip as TooltipPrimitive } from "radix-ui";
import { ComponentPropsWithoutRef, forwardRef, ReactNode } from "react";
import { Button } from "./ui/button";
import { Tooltip, TooltipContent } from "./ui/tooltip";

type Props = Omit<ComponentPropsWithoutRef<typeof Button>, "size"> & { tooltip: string; children: ReactNode };

/**
 * An icon-only button with a tooltip. Give it an aria-label too: the tooltip is for sighted users. It forwards its ref
 * and props to the <button>, so dialog triggers can wrap it (`asChild`).
 */
const IconButton = forwardRef<HTMLButtonElement, Props>(({ tooltip, variant = "outline", ...button }, ref) => (
  <Tooltip>
    {/* the Radix trigger, not the shadcn wrapper: on React 18 the wrapper would drop the ref */}
    <TooltipPrimitive.Trigger asChild>
      <Button ref={ref} type="button" size="icon" variant={variant} {...button} />
    </TooltipPrimitive.Trigger>
    <TooltipContent sideOffset={4}>{tooltip}</TooltipContent>
  </Tooltip>
));
IconButton.displayName = "IconButton";

export default IconButton;
