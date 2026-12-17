import { cn } from "cn";
import { Eye, EyeOff } from "lucide-react";
import { ChangeEvent, ComponentPropsWithoutRef, ReactNode, useId, useState } from "react";
import { Input } from "./ui/input";
import { Label } from "./ui/label";

type TextProps = ComponentPropsWithoutRef<typeof Input> & { label: ReactNode; onValueChange?: (value: string) => void };

/** A captioned input. `end` is a control drawn inside the field's right edge. */
export function TextField({ label, onValueChange, end, className, ...input }: TextProps & { end?: ReactNode }) {
  const id = useId();
  const props = { ...input, onChange: onValueChange && ((e: ChangeEvent<HTMLInputElement>) => onValueChange(e.target.value)) };
  if (!end) return <Label>{label}<Input className={className} {...props} /></Label>;
  // the control sits beside the <label>, not in it, so its name doesn't become part of the field's
  return (
    <div className="grid gap-1">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative grid">
        <Input id={id} className={cn("min-w-0 pr-11", className)} {...props} />
        <div className="absolute inset-y-0 right-0 grid">{end}</div>
      </div>
    </div>
  );
}

/** A required password with an eye to show it; `isNew` is for choosing one (minimum length, and the browser doesn't fill in the old one). */
export function PasswordField({ label, isNew, ...props }: TextProps & { isNew?: boolean }) {
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  return <TextField label={isNew ? `${label} (min 8 characters)` : label} type={shown ? "text" : "password"} autoComplete={isNew ? "new-password" : "current-password"}
                    minLength={isNew ? 8 : undefined} required autoCapitalize="none" spellCheck={false} {...props}
                    end={<button type="button" className="px-3 text-muted-foreground hover:text-foreground" aria-label="Show password" aria-pressed={shown} onClick={() => setShown(!shown)}>
                      <Icon className="size-4" aria-hidden="true" />
                    </button>} />;
}

/** A caption over a group of controls (chips, radios), which a <label> can't hold. */
export function Fieldset({ legend, children }: { legend: ReactNode; children: ReactNode }) {
  return (
    <fieldset className="grid min-w-0 gap-1.5">
      <legend className="mb-1.5 text-sm text-muted-foreground">{legend}</legend>
      {children}
    </fieldset>
  );
}
