// Pure helpers for the Employees list: its filters, their URL form and the query sent to GET /users/search.
// Filtering and paging themselves happen on the server.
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

/** The GET /users/search query for these filters: the same names as the page URL, plus the page size. */
export function searchQuery(f: EmployeeFilters, page: number): URLSearchParams {
  const q = toParams(f, page);
  q.set("page_size", String(PAGE_SIZE));
  return q;
}
