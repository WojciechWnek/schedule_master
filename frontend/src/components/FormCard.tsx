import { cn } from "cn";
import { FormEvent, ReactNode } from "react";
import { Button } from "./ui/button";
import { card } from "./ui/card";
import { ErrorText } from "./ui/typography";

interface Props {
  header: ReactNode;
  onSubmit: () => void;
  error?: string;
  submitLabel: string;
  busyLabel?: string;
  busy?: boolean;
  disabled?: boolean;
  footer?: ReactNode;
  className?: string;
  children: ReactNode; // the fields
}

/** A form on its own panel: heading, fields, error, one submit button. */
export default function FormCard({ header, onSubmit, error, submitLabel, busyLabel, busy, disabled, footer, className, children }: Props) {
  const submit = (e: FormEvent) => { e.preventDefault(); onSubmit(); };
  return (
    <form className={cn(card, "grid gap-3.5", className)} onSubmit={submit}>
      {header}
      {children}
      {error && <ErrorText role="alert">{error}</ErrorText>}
      <Button disabled={busy || disabled}>{busy && busyLabel ? busyLabel : submitLabel}</Button>
      {footer}
    </form>
  );
}
