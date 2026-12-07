import { ComponentPropsWithoutRef, ReactNode } from "react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "./ui/alert-dialog";
import IconButton from "./IconButton";

type Props = Omit<ComponentPropsWithoutRef<"button">, "title" | "onClick"> & {
  title: string;
  description: ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
  /** Set for an icon-only trigger: the text shown on hover. */
  tooltip?: string;
  children: ReactNode;
};

/** A button that asks before acting. The trigger keeps the app's own button styling. */
export default function ConfirmButton({ title, description, confirmLabel, destructive, onConfirm, tooltip, ...button }: Props) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        {tooltip ? <IconButton tooltip={tooltip} {...button} /> : <button type="button" {...button} />}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="m-0">{title}</AlertDialogTitle>
          <AlertDialogDescription className="m-0">{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant={destructive ? "destructive" : "default"} onClick={onConfirm}>{confirmLabel}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
