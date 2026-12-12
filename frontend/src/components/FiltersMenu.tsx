import { ReactNode, useEffect, useId, useRef, useState } from "react";
import { Button } from "./ui/button";

/**
 * A "Filters" button that opens a small panel for its children. Changes made inside apply as they happen (there is no
 * Apply button), so the panel only needs to stay out of the way: Escape, a click outside or Tab out of it closes it.
 */
export default function FiltersMenu({ count, onReset, children }: { count: number; onReset: () => void; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  // A Dropdown's list is portalled outside the panel but belongs to it.
  const inDropdown = (t: EventTarget | null) => t instanceof Element && t.closest("[data-dropdown-list]") !== null;

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node) && !inDropdown(e.target)) setOpen(false); };
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, [open]);

  return (
    <div className="relative ml-auto" ref={root}
      onKeyDown={(e) => { if (e.key === "Escape" && open && !inDropdown(e.target)) { e.stopPropagation(); setOpen(false); button.current?.focus(); } }}
      onBlur={(e) => { if (open && e.relatedTarget && !root.current?.contains(e.relatedTarget as Node) && !inDropdown(e.relatedTarget)) setOpen(false); }}>
      <Button type="button" variant="outline" ref={button} className={count ? "font-semibold" : undefined} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}>
        Filters{count > 0 && <span className="min-w-5 rounded-full bg-ink px-1.5 text-center text-[13px] text-sheet" aria-label={`, ${count} applied`}>{count}</span>}
      </Button>
      {open && (
        <div className="absolute top-[calc(100%+4px)] right-0 z-20 grid w-[min(340px,86vw)] gap-4 rounded-md border border-ink bg-popover p-4 shadow-pop" id={panelId} role="group" aria-label="Filters">
          {children}
          <div><Button type="button" variant="outline" disabled={count === 0} onClick={onReset}>Reset filters</Button></div>
        </div>
      )}
    </div>
  );
}
