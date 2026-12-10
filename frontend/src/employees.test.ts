import { describe, expect, it } from "vitest";
import type { Defaults, User } from "./api";
import { NO_FILTERS, effectivePrefs, activeFilterCount, filterEmployees, paginate } from "./employees";

const user = (id: number, name: string, over: Partial<User> = {}): User =>
  ({ id, name, email: `${name.toLowerCase()}@example.com`, role: "employee", is_active: true, preferred_shift: null, preferred_days: null, preferred_location_id: null, ...over });
const none = new Map<number, Defaults>();

describe("effectivePrefs", () => {
  it("uses the manager default only where the person has no preference", () => {
    const d: Defaults = { user_id: 1, shift: 2, days: [0, 1], location_id: 5 };
    expect(effectivePrefs(user(1, "A", { preferred_shift: 1 }), d)).toEqual({ shift: 1, days: [0, 1], location: 5 });
  });
});

describe("filterEmployees", () => {
  const users = [user(1, "Alice", { preferred_shift: 1, preferred_days: [0, 1, 2] }), user(2, "Bob", { preferred_shift: 2, preferred_days: [3, 4] }), user(3, "Carol")];

  it("returns everyone without filters", () => {
    expect(filterEmployees(users, none, NO_FILTERS)).toHaveLength(3);
    expect(activeFilterCount(NO_FILTERS)).toBe(0);
  });
  it("searches name and email, ignoring case and surrounding spaces", () => {
    expect(filterEmployees(users, none, { ...NO_FILTERS, search: "  BOB " }).map((u) => u.id)).toEqual([2]);
    expect(filterEmployees(users, none, { ...NO_FILTERS, search: "carol@exa" }).map((u) => u.id)).toEqual([3]);
  });
  it("filters by shift, including 'none set'", () => {
    expect(filterEmployees(users, none, { ...NO_FILTERS, shift: 1 }).map((u) => u.id)).toEqual([1]);
    expect(filterEmployees(users, none, { ...NO_FILTERS, shift: "none" }).map((u) => u.id)).toEqual([3]);
  });
  it("matches people who prefer any of the chosen days", () => {
    expect(filterEmployees(users, none, { ...NO_FILTERS, days: [2, 4] }).map((u) => u.id)).toEqual([1, 2]);
    expect(filterEmployees(users, none, { ...NO_FILTERS, days: [6] })).toEqual([]);
  });
  it("counts manager defaults as the person's preference", () => {
    const d = new Map([[3, { user_id: 3, shift: 1, days: [6], location_id: null }]]);
    expect(filterEmployees(users, d, { ...NO_FILTERS, shift: 1 }).map((u) => u.id)).toEqual([1, 3]);
    expect(filterEmployees(users, d, { ...NO_FILTERS, days: [6] }).map((u) => u.id)).toEqual([3]);
  });
  it("combines filters", () => {
    expect(filterEmployees(users, none, { search: "a", shift: 1, days: [1] }).map((u) => u.id)).toEqual([1]);
  });
});

describe("activeFilterCount", () => {
  it("counts shift and days, not the search text", () => {
    expect(activeFilterCount({ search: "x", shift: "all", days: [] })).toBe(0);
    expect(activeFilterCount({ search: "", shift: 1, days: [] })).toBe(1);
    expect(activeFilterCount({ search: "", shift: "none", days: [0, 3] })).toBe(2);
  });
});

describe("paginate", () => {
  const items = Array.from({ length: 23 }, (_, i) => i + 1);
  it("slices pages and counts them", () => {
    expect(paginate(items, 1, 10)).toMatchObject({ items: items.slice(0, 10), page: 1, pages: 3, total: 23 });
    expect(paginate(items, 3, 10).items).toEqual([21, 22, 23]);
  });
  it("clamps an out-of-range page and handles an empty list", () => {
    expect(paginate(items, 9, 10).page).toBe(3);
    expect(paginate(items, 0, 10).page).toBe(1);
    expect(paginate([], 4, 10)).toMatchObject({ items: [], page: 1, pages: 1, total: 0 });
  });
});
