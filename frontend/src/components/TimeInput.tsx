import { cn } from "cn";
import { ChevronDown } from "lucide-react";
import { KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { MENU_LIST, PICKER_TRIGGER } from "./ui/menu";

/** "00:00", "00:30" … "23:30". */
export const HALF_HOURS = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);

/** The list offered: every half hour, plus 23:59 so "end of day" is unambiguous (00:00 would read as the start of the day). */
export const TIME_OPTIONS = [...HALF_HOURS, "23:59"];

/**
 * A 24-hour time picker in 30-minute steps (plus 23:59). <input type="time"> follows the OS locale (AM/PM on many machines), and a native
 * <select> opens a list as tall as the screen, so this is a small listbox with a capped, scrollable height (not a native control).
 * A value off the grid (e.g. an existing 09:15 shift) stays in the list so editing never changes it silently.
 */
export default function TimeInput({ value, onChange, disabled, id }: { value: string; onChange: (v: string) => void; disabled?: boolean; id?: string }) {
  const options = value && !TIME_OPTIONS.includes(value) ? [...TIME_OPTIONS, value].sort() : TIME_OPTIONS;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const listId = useId();

  const show = () => { setActive(Math.max(0, options.indexOf(value))); setOpen(true); };
  const pick = (t: string) => { onChange(t); setOpen(false); };

  // Keep the highlighted option in view (on open it is the current value).
  useEffect(() => {
    if (open) (list.current?.children[active] as HTMLElement | undefined)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape" && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); return; } // don't close the dialog too
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return show();
      setActive((a) => Math.min(options.length - 1, Math.max(0, a + (e.key === "ArrowDown" ? 1 : -1))));
    } else if (e.key === "Enter" && open) {
      e.preventDefault(); // not a form submit
      pick(options[active]);
    } else if (e.key === "Tab") setOpen(false);
  };

  return (
    <div className="relative" ref={root} onBlur={(e) => { if (!root.current?.contains(e.relatedTarget as Node | null)) setOpen(false); }}>
      <button type="button" id={id} className={cn(PICKER_TRIGGER, "w-full")} disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-controls={listId}
        onClick={() => (open ? setOpen(false) : show())} onKeyDown={onKeyDown}>{value}<ChevronDown aria-hidden="true" /></button>
      {open && (
        // preventDefault: a click inside a <label> would otherwise be forwarded to the button and close the list again.
        <ul className={cn(MENU_LIST, "absolute top-[calc(100%+2px)] right-0 left-0 z-20 max-h-52 overflow-y-auto")} id={listId} role="listbox" ref={list} onMouseDown={(e) => e.preventDefault()} onClick={(e) => e.preventDefault()}>
          {options.map((t, i) => (
            <li key={t} role="option" aria-selected={t === value} className={cn("cursor-pointer px-3 py-1.5 text-[15px] text-foreground aria-selected:font-semibold aria-selected:shadow-[inset_3px_0_var(--color-ink)]", i === active && "bg-muted")}
              onMouseEnter={() => setActive(i)} onClick={() => pick(t)}>{t}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
