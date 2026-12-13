// Pure helpers for the Employees list: its filters, their URL form and the query sent to GET /users/search.
// Filtering and paging themselves happen on the server.
import type { Defaults, User } from "./api";

/** Rows per page offered on the paged lists (Employees, Schedule); "all" shows everyone on one page. */
export const LIMITS = [10, 30, "all"] as const;
export type Limit = (typeof LIMITS)[number];
export const DEFAULT_LIMIT: Limit = 10;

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
// ?q=ann&shift=2|none&days=mon,wed,fri&page=2&limit=30 (page and limit are always written, filters only when set, commas
// stay literal; anything unparseable is ignored). The server takes the same names.
export const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]; // position = weekday number, Monday=0
const toInt = (v: string) => (/^\d+$/.test(v) ? Number(v) : null);

export function parseFilters(p: URLSearchParams): EmployeeFilters {
  const shiftParam = p.get("shift");
  const shift = shiftParam === "none" ? "none" : (shiftParam && toInt(shiftParam)) || "all";
  const days = [...new Set((p.get("days") ?? "").split(",").map((d) => DAY_KEYS.indexOf(d.trim().toLowerCase())).filter((d) => d >= 0))].sort((a, b) => a - b);
  return { search: p.get("q") ?? "", shift, days };
}

export const parsePage = (p: URLSearchParams): number => Math.max(1, toInt(p.get("page") ?? "") ?? 1);

export const parseLimit = (p: URLSearchParams): Limit => LIMITS.find((l) => String(l) === p.get("limit")) ?? DEFAULT_LIMIT;

/** The filters as "name=value" parts, the ones that are set. Built by hand because URLSearchParams would escape the commas in days. */
export function filterParams(f: EmployeeFilters): string[] {
  const parts: string[] = [];
  if (f.search) parts.push(`q=${encodeURIComponent(f.search)}`);
  if (f.shift !== "all") parts.push(`shift=${f.shift}`);
  if (f.days.length) parts.push(`days=${f.days.map((d) => DAY_KEYS[d]).join(",")}`);
  return parts;
}

/** The query string (no leading "?") for these filters, used for both the page URL and GET /users/search. */
export const toQuery = (f: EmployeeFilters, page = 1, limit: Limit = DEFAULT_LIMIT): string =>
  [...filterParams(f), `page=${page}`, `limit=${limit}`].join("&");

/** How many of the dropdown filters (shift, days) are set; the search box is shown on its own. */
export const activeFilterCount = (f: EmployeeFilters) => Number(f.shift !== "all") + Number(f.days.length > 0);
