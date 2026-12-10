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
