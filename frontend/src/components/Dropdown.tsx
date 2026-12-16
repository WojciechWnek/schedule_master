import { cn } from "cn";
import { Check, ChevronDown } from "lucide-react";
import { ComponentPropsWithoutRef, forwardRef, ReactNode } from "react";
import { DropdownMenu, Select } from "radix-ui";
import { MENU_ITEM, MENU_LIST, PICKER_TRIGGER } from "./ui/menu";
import { Pill } from "./ui/pill";

/** `mark` follows the label in a `multiple` list, whose chosen values show as pills. */
export interface DropdownOption { value: string; label: string; mark?: ReactNode }

interface Common { options: DropdownOption[]; className?: string; "aria-label"?: string }
export type DropdownProps = Common & (
  | { multiple?: false; value: string; onChange: (value: string) => void }
  | { multiple: true; value: string[]; onChange: (value: string[]) => void; emptyLabel: string }
);

// Radix reserves "" for "nothing chosen", but "" is a real choice here ("Not set"), so it travels under another name.
const EMPTY = "__empty__";
const encode = (v: string) => v || EMPTY;

const LIST = cn(MENU_LIST, "z-[60] overflow-hidden");
const ITEM = cn(MENU_ITEM, "justify-between gap-4");

/** The closed control, the same for one choice and for several. */
const Trigger = forwardRef<HTMLButtonElement, ComponentPropsWithoutRef<"button"> & { valueClassName?: string }>(({ children, className, valueClassName = "truncate", ...props }, ref) => (
  <button type="button" ref={ref} className={cn(PICKER_TRIGGER, className)} {...props}>
    <span className={valueClassName}>{children}</span>
    <ChevronDown aria-hidden="true" />
  </button>
));

/** Pick from a list: one value, or any number with `multiple`. Used instead of a native <select> everywhere in the app. */
export default function Dropdown(props: DropdownProps) {
  const { options, className, "aria-label": ariaLabel } = props;
  // data-dropdown-list lets containers (the Filters panel) know the list, though portalled, is part of them
  if (props.multiple) {
    const { value, onChange, emptyLabel } = props;
    const chosen = options.filter((o) => value.includes(o.value));
    const toggle = (v: string) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
    return (
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <Trigger className={className} aria-label={ariaLabel} valueClassName={chosen.length ? "flex flex-wrap gap-1.5" : "truncate"}>
            {chosen.length ? chosen.map((o) => <Pill key={o.value} className="inline-flex items-center gap-1">{o.label}{o.mark}</Pill>) : emptyLabel}
          </Trigger>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content className={cn(LIST, "max-h-[min(240px,var(--radix-dropdown-menu-content-available-height))] min-w-(--radix-dropdown-menu-trigger-width) overflow-y-auto")}
                                sideOffset={2} data-dropdown-list="">
            {options.map((o) => (
              // preventDefault keeps the list open, so several can be ticked in one go
              <DropdownMenu.CheckboxItem key={o.value} className={ITEM} checked={value.includes(o.value)}
                                         onCheckedChange={() => toggle(o.value)} onSelect={(e) => e.preventDefault()}>
                <span className="mr-auto flex items-center gap-2">{o.label}{o.mark}</span>
                <DropdownMenu.ItemIndicator className="inline-flex"><Check aria-hidden="true" /></DropdownMenu.ItemIndicator>
              </DropdownMenu.CheckboxItem>
            ))}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    );
  }
  const { value, onChange } = props;
  return (
    <Select.Root value={encode(value)} onValueChange={(v) => onChange(v === EMPTY ? "" : v)}>
      <Select.Trigger asChild>
        <Trigger className={className} aria-label={ariaLabel}><Select.Value /></Trigger>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content className={cn(LIST, "max-h-[min(240px,var(--radix-select-content-available-height))] min-w-(--radix-select-trigger-width)")}
                        position="popper" sideOffset={2} data-dropdown-list="">
          <Select.Viewport>
            {options.map((o) => (
              <Select.Item key={o.value} value={encode(o.value)} className={ITEM}>
                <Select.ItemText>{o.label}</Select.ItemText>
                <Select.ItemIndicator className="inline-flex"><Check aria-hidden="true" /></Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
