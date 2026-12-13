import { ComponentPropsWithoutRef, ReactNode } from "react";
import { Input } from "./ui/input";
import { Label } from "./ui/label";

type TextProps = ComponentPropsWithoutRef<typeof Input> & { label: ReactNode; onValueChange?: (value: string) => void };

/** A captioned input. */
export function TextField({ label, onValueChange, ...input }: TextProps) {
  return <Label>{label}<Input {...input} onChange={onValueChange && ((e) => onValueChange(e.target.value))} /></Label>;
}

/** A required password; `isNew` is for choosing one (minimum length, and the browser doesn't fill in the old one). */
export function PasswordField({ label, isNew, ...props }: TextProps & { isNew?: boolean }) {
  return <TextField label={isNew ? `${label} (min 8 characters)` : label} type="password" autoComplete={isNew ? "new-password" : "current-password"}
                    minLength={isNew ? 8 : undefined} required {...props} />;
}

/** A caption over a group of controls (chips, radios), which a <label> can't hold. */
export function Fieldset({ legend, children }: { legend: ReactNode; children: ReactNode }) {
  return (
    <fieldset className="grid gap-1.5">
      <legend className="mb-1.5 text-sm text-muted-foreground">{legend}</legend>
      {children}
    </fieldset>
  );
}
