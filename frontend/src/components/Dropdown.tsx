import { Check } from "lucide-react";
import { Select } from "radix-ui";
import { CSSProperties } from "react";

export interface DropdownOption { value: string; label: string }

// Radix reserves "" for "nothing chosen", but "" is a real choice here ("Not set"), so it travels under another name.
const EMPTY = "__empty__";
const encode = (v: string) => v || EMPTY;

/** Pick one value from a list. Used instead of a native <select> everywhere in the app. */
export default function Dropdown({ value, options, onChange, style, "aria-label": ariaLabel }: {
  value: string; options: DropdownOption[]; onChange: (value: string) => void; style?: CSSProperties; "aria-label"?: string;
}) {
  return (
    <Select.Root value={encode(value)} onValueChange={(v) => onChange(v === EMPTY ? "" : v)}>
      <Select.Trigger className="dropdown" style={style} aria-label={ariaLabel}>
        <Select.Value />
      </Select.Trigger>
      <Select.Portal>
        {/* data-dropdown-list lets containers (the Filters panel) know the list, though portalled, is part of them */}
        <Select.Content className="dropdown-list" position="popper" sideOffset={2} data-dropdown-list="">
          <Select.Viewport>
            {options.map((o) => (
              <Select.Item key={o.value} value={encode(o.value)} className="menu-item dropdown-item">
                <Select.ItemText>{o.label}</Select.ItemText>
                <Select.ItemIndicator className="dropdown-check"><Check aria-hidden="true" /></Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
