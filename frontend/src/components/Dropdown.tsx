import { cn } from "cn";
import { Check, ChevronDown } from "lucide-react";
import { Select } from "radix-ui";
import { MENU_ITEM, MENU_LIST, PICKER_TRIGGER } from "./ui/menu";

export interface DropdownOption { value: string; label: string }

// Radix reserves "" for "nothing chosen", but "" is a real choice here ("Not set"), so it travels under another name.
const EMPTY = "__empty__";
const encode = (v: string) => v || EMPTY;

/** Pick one value from a list. Used instead of a native <select> everywhere in the app. */
export default function Dropdown({ value, options, onChange, className, "aria-label": ariaLabel }: {
  value: string; options: DropdownOption[]; onChange: (value: string) => void; className?: string; "aria-label"?: string;
}) {
  return (
    <Select.Root value={encode(value)} onValueChange={(v) => onChange(v === EMPTY ? "" : v)}>
      <Select.Trigger className={cn(PICKER_TRIGGER, className)} aria-label={ariaLabel}>
        <span className="truncate"><Select.Value /></span>
        <ChevronDown aria-hidden="true" />
      </Select.Trigger>
      <Select.Portal>
        {/* data-dropdown-list lets containers (the Filters panel) know the list, though portalled, is part of them */}
        <Select.Content className={cn(MENU_LIST, "z-[60] max-h-[min(240px,var(--radix-select-content-available-height))] min-w-(--radix-select-trigger-width) overflow-hidden")}
                        position="popper" sideOffset={2} data-dropdown-list="">
          <Select.Viewport>
            {options.map((o) => (
              <Select.Item key={o.value} value={encode(o.value)} className={cn(MENU_ITEM, "justify-between gap-4")}>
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
