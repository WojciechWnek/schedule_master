import { ComponentPropsWithoutRef, ReactNode } from "react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "./ui/alert-dialog";
import { Button } from "./ui/button";
import IconButton from "./IconButton";

type Props = Omit<ComponentPropsWithoutRef<typeof Button>, "title" | "onClick" | "size"> & {
  title: string;
  description: ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
  /** Set for an icon-only trigger: the text shown on hover. */
  tooltip?: string;
  children: ReactNode;
};

/** A button that asks before acting. */
export default function ConfirmButton({ title, description, confirmLabel, destructive, onConfirm, tooltip, variant = "outline", ...button }: Props) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        {tooltip ? <IconButton tooltip={tooltip} variant={variant} {...button} /> : <Button type="button" variant={variant} {...button} />}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="wrap-anywhere">{title}</AlertDialogTitle>
          <AlertDialogDescription className="wrap-anywhere">{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant={destructive ? "destructive" : "default"} onClick={onConfirm}>{confirmLabel}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
