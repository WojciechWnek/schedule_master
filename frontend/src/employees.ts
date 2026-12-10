// Pure helpers for the Employees list (filtering and paging), kept apart from the page so they can be unit-tested.
import type { Defaults, User } from "./api";

export const PAGE_SIZE = 10;

/** What auto-schedule would use for a person: their own preference, otherwise the manager's default. */
export function effectivePrefs(u: User, d?: Defaults) {
  return {
    shift: u.preferred_shift ?? d?.shift ?? null,
    days: u.preferred_days ?? d?.days ?? null,
    location: u.preferred_location_id ?? d?.location_id ?? null,
  };
}

export interface EmployeeFilters {
  search: string;
  /** "all", "none" (no shift set) or a shift type id. */
  shift: "all" | "none" | number;
  /** Day numbers (0 = Mon); a person matches when they prefer at least one of them. Empty = no filter. */
  days: number[];
}
export const NO_FILTERS: EmployeeFilters = { search: "", shift: "all", days: [] };

// The list state lives in the URL so a filtered view can be bookmarked, shared or reloaded:
// ?q=ann&shift=2|none&days=0,2,4&page=2 (only non-default values are written; anything unparseable is ignored).
const toInt = (v: string) => (/^\d+$/.test(v) ? Number(v) : null);

export function parseFilters(p: URLSearchParams): EmployeeFilters {
  const shiftParam = p.get("shift");
  const shift = shiftParam === "none" ? "none" : (shiftParam && toInt(shiftParam)) || "all";
  const days = [...new Set((p.get("days") ?? "").split(",").map(toInt).filter((d): d is number => d !== null && d <= 6))].sort((a, b) => a - b);
  return { search: p.get("q") ?? "", shift, days };
}

export const parsePage = (p: URLSearchParams): number => Math.max(1, toInt(p.get("page") ?? "") ?? 1);

export function toParams(f: EmployeeFilters, page = 1): URLSearchParams {
  const p = new URLSearchParams();
  if (f.search) p.set("q", f.search);
  if (f.shift !== "all") p.set("shift", String(f.shift));
  if (f.days.length) p.set("days", f.days.join(","));
  if (page > 1) p.set("page", String(page));
  return p;
}

/** How many of the dropdown filters (shift, days) are set; the search box is shown on its own. */
export const activeFilterCount = (f: EmployeeFilters) => Number(f.shift !== "all") + Number(f.days.length > 0);

export function filterEmployees(users: User[], defaults: Map<number, Defaults>, f: EmployeeFilters): User[] {
  const q = f.search.trim().toLowerCase();
  return users.filter((u) => {
    if (q && !u.name.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q)) return false;
    const p = effectivePrefs(u, defaults.get(u.id));
    if (f.shift === "none" ? p.shift !== null : f.shift !== "all" && p.shift !== f.shift) return false;
    if (f.days.length && !f.days.some((d) => p.days?.includes(d))) return false;
    return true;
  });
}

/** One page of items; `page` is clamped to the valid range (1-based) so a shrinking list never shows an empty page. */
export function paginate<T>(items: T[], page: number, size = PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(1, page), pages);
  return { items: items.slice((current - 1) * size, current * size), page: current, pages, total: items.length };
}
