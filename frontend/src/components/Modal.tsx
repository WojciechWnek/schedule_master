import { cn } from "cn";
import { ComponentPropsWithoutRef, ReactNode } from "react";
import { Button } from "./ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "./ui/dialog";

type Props = Omit<ComponentPropsWithoutRef<typeof DialogContent>, "title" | "showCloseButton"> & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger?: ReactNode; // the button that opens it, if it has one
  title: ReactNode;
  description?: ReactNode;
  /** For tall content. Not for dialogs with a TimeInput: its list has to be able to hang outside the box. */
  scroll?: boolean;
};

/** Every dialog in the app: trigger, heading and body. */
export default function Modal({ open, onOpenChange, trigger, title, description, scroll, className, children, ...content }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent showCloseButton={false} className={cn(scroll && "max-h-[calc(100dvh-2rem)] overflow-y-auto", className)}
                     {...(!description && { "aria-describedby": undefined })} {...content}>
        <DialogHeader className="min-w-0">
          <DialogTitle className="wrap-anywhere">{title}</DialogTitle>
          {description && <DialogDescription className="wrap-anywhere">{description}</DialogDescription>}
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

/** A dialog's button row: Cancel and the main action on the right, anything in `start` on the left. */
export function DialogActions({ cancelLabel = "Cancel", cancelDisabled, start, children }: {
  cancelLabel?: string; cancelDisabled?: boolean; start?: ReactNode; children: ReactNode;
}) {
  return (
    <DialogFooter>
      {start && <div className="grid sm:mr-auto">{start}</div>}
      <DialogClose asChild><Button type="button" variant="outline" disabled={cancelDisabled}>{cancelLabel}</Button></DialogClose>
      {children}
    </DialogFooter>
  );
}
