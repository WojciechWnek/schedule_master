import { ComponentPropsWithoutRef, ReactNode } from "react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "./ui/alert-dialog";

type Props = Omit<ComponentPropsWithoutRef<"button">, "title" | "onClick"> & {
  title: string;
  description: ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
};

/** A button that asks before acting. The trigger keeps the app's own button styling. */
export default function ConfirmButton({ title, description, confirmLabel, destructive, onConfirm, ...button }: Props) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild><button type="button" {...button} /></AlertDialogTrigger>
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
