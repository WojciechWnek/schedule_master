import { describe, expect, it } from "vitest";
import type { Defaults, User } from "./api";
import { NO_FILTERS, activeFilterCount, effectivePrefs, parseFilters, parsePage, searchQuery, toQuery } from "./employees";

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
  it("writes only non-default values, with day names and literal commas", () => {
    expect(toQuery(NO_FILTERS)).toBe("");
    expect(toQuery({ search: "ann lee", shift: 2, days: [0, 2, 4] }, 3)).toBe("q=ann%20lee&shift=2&days=mon,wed,fri&page=3");
    expect(toQuery({ ...NO_FILTERS, shift: "none" })).toBe("shift=none");
    expect(toQuery({ ...NO_FILTERS, days: [5, 6] })).toBe("days=sat,sun");
  });
  it("round-trips filters and page", () => {
    const f = { search: "o'neil & co+", shift: 1, days: [1, 6] };
    expect(parseFilters(url(toQuery(f, 2)))).toEqual(f);
    expect(parsePage(url(toQuery(f, 2)))).toBe(2);
    expect(parseFilters(url(toQuery({ ...NO_FILTERS, shift: "none" }))).shift).toBe("none");
  });
  it("reads names in any case, sorted and de-duplicated, and ignores garbage", () => {
    expect(parseFilters(url("days=SUN, mon,mon"))).toEqual({ ...NO_FILTERS, days: [0, 6] });
    expect(parseFilters(url("shift=abc&days=9,x,wed,0,-1&page=0"))).toEqual({ search: "", shift: "all", days: [2] });
    expect(parsePage(url("page=0"))).toBe(1);
    expect(parsePage(url("page=abc"))).toBe(1);
    expect(parseFilters(url(""))).toEqual(NO_FILTERS);
  });
});

describe("searchQuery", () => {
  it("is the URL form plus the page size", () => {
    expect(searchQuery(NO_FILTERS, 1)).toBe("page_size=10");
    expect(searchQuery({ search: "ann", shift: "none", days: [0, 6] }, 2)).toBe("q=ann&shift=none&days=mon,sun&page=2&page_size=10");
  });
});
