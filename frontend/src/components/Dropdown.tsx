import { cn } from "cn";
import { Check, ChevronDown, X } from "lucide-react";
import { ComponentPropsWithoutRef, forwardRef, ReactNode } from "react";
import { DropdownMenu, Select } from "radix-ui";
import { MENU_ITEM, MENU_LIST, PICKER_TRIGGER } from "./ui/menu";
import { CHIP, CHIP_ON, CHIP_SMALL } from "./ui/chip";
import { Truncate } from "./ui/truncate";

/** `mark` follows the label in a `multiple` list, whose chosen values show as pills above it, out of the list. */
export interface DropdownOption { value: string; label: string; mark?: ReactNode }

interface Common { options: DropdownOption[]; className?: string; "aria-label"?: string }
export type DropdownProps = Common & (
  | { multiple?: false; value: string; onChange: (value: string) => void }
  | { multiple: true; value: string[]; onChange: (value: string[]) => void; emptyLabel: string; addLabel: string; doneLabel: string; small?: boolean }
);

// Radix reserves "" for "nothing chosen", but "" is a real choice here ("Not set"), so it travels under another name.
const EMPTY = "__empty__";
const encode = (v: string) => v || EMPTY;

const LIST = cn(MENU_LIST, "z-[60] max-w-[min(360px,calc(100vw-2rem))] overflow-hidden");
const ITEM = cn(MENU_ITEM, "justify-between gap-4");

/** The closed control, the same for one choice and for several. */
const Trigger = forwardRef<HTMLButtonElement, ComponentPropsWithoutRef<"button">>(({ children, className, ...props }, ref) => (
  <button type="button" ref={ref} className={cn(PICKER_TRIGGER, className)} {...props}>
    <span className="truncate">{children}</span>
    <ChevronDown aria-hidden="true" />
  </button>
));

/** Pick from a list: one value, or any number with `multiple`. Used instead of a native <select> everywhere in the app. */
export default function Dropdown(props: DropdownProps) {
  const { options, className, "aria-label": ariaLabel } = props;
  // data-dropdown-list lets containers (the Filters panel) know the list, though portalled, is part of them
  if (props.multiple) {
    const { value, onChange, emptyLabel, addLabel, doneLabel, small } = props;
    const chosen = options.filter((o) => value.includes(o.value));
    const left = options.filter((o) => !value.includes(o.value));
    return (
      <div className="grid min-w-0 justify-items-start gap-2">
        <div className="flex min-h-9 flex-wrap items-center gap-2">
          {chosen.length ? chosen.map((o) => (
            <span key={o.value} className={cn(CHIP, CHIP_ON, small && CHIP_SMALL, "gap-1.5 pr-2.5")}>
              <Truncate className="max-w-[180px]">{o.label}</Truncate>{o.mark}
              <button type="button" className="inline-flex rounded-full text-sheet/70 hover:text-sheet" aria-label={`Remove ${o.label}`}
                      onClick={() => onChange(value.filter((v) => v !== o.value))}>
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </span>
          )) : <span className="text-base text-muted-foreground">{emptyLabel}</span>}
        </div>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild><Trigger className={cn("min-w-48", className)}>{addLabel}</Trigger></DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content className={cn(LIST, "max-h-[min(240px,var(--radix-dropdown-menu-content-available-height))] min-w-(--radix-dropdown-menu-trigger-width) overflow-y-auto")}
                                  sideOffset={2} data-dropdown-list="">
              {/* with nothing left to add, the list says so */}
              {left.length === 0 && <DropdownMenu.Label className="px-3.5 py-2 text-[15px] text-muted-foreground">{doneLabel}</DropdownMenu.Label>}
              {left.map((o) => (
                <DropdownMenu.Item key={o.value} className={ITEM} onSelect={() => onChange([...value, o.value])}>
                  <span className="mr-auto flex min-w-0 items-center gap-2"><Truncate>{o.label}</Truncate>{o.mark}</span>
                </DropdownMenu.Item>
              ))}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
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
                <Truncate title={o.label}><Select.ItemText>{o.label}</Select.ItemText></Truncate>
                <Select.ItemIndicator className="inline-flex"><Check aria-hidden="true" /></Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
