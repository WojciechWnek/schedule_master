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
// ?q=ann&shift=2|none&days=mon,wed,fri&page=2 (only non-default values are written, commas stay literal; anything
// unparseable is ignored). The server takes the same names.
export const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]; // position = weekday number, Monday=0
const toInt = (v: string) => (/^\d+$/.test(v) ? Number(v) : null);

export function parseFilters(p: URLSearchParams): EmployeeFilters {
  const shiftParam = p.get("shift");
  const shift = shiftParam === "none" ? "none" : (shiftParam && toInt(shiftParam)) || "all";
  const days = [...new Set((p.get("days") ?? "").split(",").map((d) => DAY_KEYS.indexOf(d.trim().toLowerCase())).filter((d) => d >= 0))].sort((a, b) => a - b);
  return { search: p.get("q") ?? "", shift, days };
}

export const parsePage = (p: URLSearchParams): number => Math.max(1, toInt(p.get("page") ?? "") ?? 1);

/** The query string (no leading "?") for these filters. Built by hand because URLSearchParams would escape the commas in days. */
export function toQuery(f: EmployeeFilters, page = 1): string {
  const parts: string[] = [];
  if (f.search) parts.push(`q=${encodeURIComponent(f.search)}`);
  if (f.shift !== "all") parts.push(`shift=${f.shift}`);
  if (f.days.length) parts.push(`days=${f.days.map((d) => DAY_KEYS[d]).join(",")}`);
  if (page > 1) parts.push(`page=${page}`);
  return parts.join("&");
}

/** How many of the dropdown filters (shift, days) are set; the search box is shown on its own. */
export const activeFilterCount = (f: EmployeeFilters) => Number(f.shift !== "all") + Number(f.days.length > 0);

/** The GET /users/search query for these filters: the same names as the page URL, plus the page size. */
export const searchQuery = (f: EmployeeFilters, page: number): string => [toQuery(f, page), `page_size=${PAGE_SIZE}`].filter(Boolean).join("&");
