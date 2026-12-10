import { describe, expect, it } from "vitest";
import type { Defaults, User } from "./api";
import { NO_FILTERS, activeFilterCount, effectivePrefs, parseFilters, parsePage, searchQuery, toParams } from "./employees";

const user = (id: number, name: string, over: Partial<User> = {}): User =>
  ({ id, name, email: `${name.toLowerCase()}@example.com`, role: "employee", is_active: true, preferred_shift: null, preferred_days: null, preferred_location_id: null, ...over });

describe("effectivePrefs", () => {
  it("uses the manager default only where the person has no preference", () => {
    const d: Defaults = { user_id: 1, shift: 2, days: [0, 1], location_id: 5 };
    expect(effectivePrefs(user(1, "A", { preferred_shift: 1 }), d)).toEqual({ shift: 1, days: [0, 1], location: 5 });
  });
});

describe("activeFilterCount", () => {
  it("counts shift and days, not the search text", () => {
    expect(activeFilterCount({ search: "x", shift: "all", days: [] })).toBe(0);
    expect(activeFilterCount({ search: "", shift: 1, days: [] })).toBe(1);
    expect(activeFilterCount({ search: "", shift: "none", days: [0, 3] })).toBe(2);
  });
});

describe("URL state", () => {
  const url = (s: string) => new URLSearchParams(s);
  it("writes only non-default values", () => {
    expect(toParams(NO_FILTERS).toString()).toBe("");
    expect(toParams({ search: "ann lee", shift: 2, days: [0, 2, 4] }, 3).toString()).toBe("q=ann+lee&shift=2&days=0%2C2%2C4&page=3");
    expect(toParams({ ...NO_FILTERS, shift: "none" }).toString()).toBe("shift=none");
  });
  it("round-trips filters and page", () => {
    const f = { search: "o'neil & co", shift: 1, days: [1, 6] };
    expect(parseFilters(toParams(f, 2))).toEqual(f);
    expect(parsePage(toParams(f, 2))).toBe(2);
    expect(parseFilters(toParams({ ...NO_FILTERS, shift: "none" })).shift).toBe("none");
  });
  it("ignores garbage", () => {
    expect(parseFilters(url("shift=abc&days=9,x,3,3,-1&page=0"))).toEqual({ search: "", shift: "all", days: [3] });
    expect(parsePage(url("page=0"))).toBe(1);
    expect(parsePage(url("page=abc"))).toBe(1);
    expect(parseFilters(url(""))).toEqual(NO_FILTERS);
  });
});

describe("searchQuery", () => {
  it("is the URL form plus the page size", () => {
    expect(searchQuery(NO_FILTERS, 1).toString()).toBe("page_size=10");
    expect(searchQuery({ search: "ann", shift: "none", days: [0, 6] }, 2).toString()).toBe("q=ann&shift=none&days=0%2C6&page=2&page_size=10");
  });
});
