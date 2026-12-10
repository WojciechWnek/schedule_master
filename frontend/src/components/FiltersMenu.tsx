import { ReactNode, useEffect, useId, useRef, useState } from "react";

/**
 * A "Filters" button that opens a small panel for its children. Changes made inside apply as they happen (there is no
 * Apply button), so the panel only needs to stay out of the way: Escape, a click outside or Tab out of it closes it.
 */
export default function FiltersMenu({ count, onReset, children }: { count: number; onReset: () => void; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, [open]);

  return (
    <div className="menu" ref={root}
      onKeyDown={(e) => { if (e.key === "Escape" && open) { e.stopPropagation(); setOpen(false); button.current?.focus(); } }}
      onBlur={(e) => { if (open && e.relatedTarget && !root.current?.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <button type="button" ref={button} className={count ? "menu-btn active" : "menu-btn"} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}>
        Filters{count > 0 && <span className="menu-count" aria-label={`, ${count} applied`}>{count}</span>}
      </button>
      {open && (
        <div className="menu-panel" id={panelId} role="group" aria-label="Filters">
          {children}
          <div className="actions"><button type="button" disabled={count === 0} onClick={onReset}>Reset filters</button></div>
        </div>
      )}
    </div>
  );
}
