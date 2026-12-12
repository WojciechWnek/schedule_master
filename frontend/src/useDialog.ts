import { RefObject, useEffect } from "react";

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Modal behaviour for a dialog element: focus moves into it when it opens, Tab stays inside it,
 * Escape closes it, and focus returns to whatever opened it when it closes.
 * Pass `view` when the dialog swaps its content for a different element, so the behaviour re-attaches.
 */
export function useDialog(ref: RefObject<HTMLElement>, onClose: () => void, view: unknown = null) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const opener = document.activeElement as HTMLElement | null;
    // Keep an autoFocus'd field if there is one; otherwise focus the first control.
    if (!el.contains(document.activeElement)) el.querySelector<HTMLElement>(FOCUSABLE)?.focus();

    const onKey = (e: KeyboardEvent) => {
      // defaultPrevented: an open Dropdown inside the dialog has already used this Escape to close its list.
      if (e.key === "Escape") { if (!e.defaultPrevented) { e.stopPropagation(); onClose(); } return; }
      if (e.key !== "Tab") return;
      const items = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); opener?.focus?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-run only when the dialog view changes; onClose is stable in practice
  }, [view]);
}
