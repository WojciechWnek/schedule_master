import { describe, expect, it } from "vitest";
import type { Defaults, User } from "./api";
import { NO_FILTERS, activeFilterCount, dayTags, effectivePrefs, locationTags, parseFilters, parseLimit, parsePage, toQuery } from "./employees";

const user = (id: number, name: string, over: Partial<User> = {}): User =>
  ({ id, name, email: `${name.toLowerCase()}@example.com`, role: "employee", is_active: true, preferred_shift: null, preferred_days: null, preferred_location_id: null, ...over });

describe("effectivePrefs", () => {
  it("uses the manager default only where the person has no preference", () => {
    const d: Defaults = { user_id: 1, shift: 2, days: [0, 1], location_id: 5 };
    expect(effectivePrefs(user(1, "A", { preferred_shift: 1 }), d)).toEqual({ shift: 1, days: [0, 1], location: 5 });
  });
});

describe("activeFilterCount", () => {
  it("counts shift, days and location, not the search text", () => {
    expect(activeFilterCount({ search: "x", shift: "all", days: [], location: "all" })).toBe(0);
    expect(activeFilterCount({ search: "", shift: 1, days: [], location: "all" })).toBe(1);
    expect(activeFilterCount({ search: "", shift: "none", days: [0, 3], location: "none" })).toBe(3);
  });
});

describe("URL state", () => {
  const url = (s: string) => new URLSearchParams(s);
  it("writes only non-default values, with day names and literal commas", () => {
    expect(toQuery(NO_FILTERS)).toBe("page=1&limit=10");
    expect(toQuery({ search: "ann lee", shift: 2, days: [0, 2, 4], location: "all" }, 3)).toBe("q=ann%20lee&shift=2&days=mon,wed,fri&page=3&limit=10");
    expect(toQuery({ ...NO_FILTERS, shift: "none" })).toBe("shift=none&page=1&limit=10");
    expect(toQuery({ ...NO_FILTERS, days: [5, 6] })).toBe("days=sat,sun&page=1&limit=10");
  });
  it("round-trips filters and page", () => {
    const f = { search: "o'neil & co+", shift: 1, days: [1, 6], location: "all" as const };
    expect(parseFilters(url(toQuery(f, 2)))).toEqual(f);
    expect(parsePage(url(toQuery(f, 2)))).toBe(2);
    expect(parseFilters(url(toQuery({ ...NO_FILTERS, shift: "none" }))).shift).toBe("none");
  });
  it("keeps the location filter", () => {
    expect(toQuery({ ...NO_FILTERS, location: 3 })).toBe("location=3&page=1&limit=10");
    expect(parseFilters(url("location=none")).location).toBe("none");
    expect(parseFilters(url("location=abc")).location).toBe("all");
  });
  it("reads names in any case, sorted and de-duplicated, and ignores garbage", () => {
    expect(parseFilters(url("days=SUN, mon,mon"))).toEqual({ ...NO_FILTERS, days: [0, 6] });
    expect(parseFilters(url("shift=abc&days=9,x,wed,0,-1&page=0"))).toEqual({ search: "", shift: "all", days: [2], location: "all" });
    expect(parsePage(url("page=0"))).toBe(1);
    expect(parsePage(url("page=abc"))).toBe(1);
    expect(parseFilters(url(""))).toEqual(NO_FILTERS);
  });
});

describe("limit", () => {
  const url = (s: string) => new URLSearchParams(s);
  it("is 10, 30 or all, defaulting to 10", () => {
    expect(parseLimit(url("limit=30"))).toBe(30);
    expect(parseLimit(url("limit=all"))).toBe("all");
    for (const bad of ["", "limit=25", "limit=ALL", "limit=abc"]) expect(parseLimit(url(bad))).toBe(10);
  });
  it("is written into the query next to the page", () => {
    expect(toQuery({ search: "ann", shift: "none", days: [0, 6], location: "all" }, 2, "all")).toBe("q=ann&shift=none&days=mon,sun&page=2&limit=all");
  });
});

describe("where a preference comes from", () => {
  it("marks the employee's days as theirs and the manager's other days as assigned", () => {
    expect(dayTags([0, 2], [2, 5]).map((t) => [t.day, t.source])).toEqual([[0, "preferred"], [2, "preferred"], [5, "assigned"]]);
    expect(dayTags(null, [1])).toEqual([{ day: 1, source: "assigned" }]);
    expect(dayTags(null, null)).toEqual([]);
  });
  it("lists the manager's location only when it differs", () => {
    expect(locationTags(1, 2)).toEqual([{ id: 1, source: "preferred" }, { id: 2, source: "assigned" }]);
    expect(locationTags(1, 1)).toEqual([{ id: 1, source: "preferred" }]);
    expect(locationTags(null, 3)).toEqual([{ id: 3, source: "assigned" }]);
    expect(locationTags(null, null)).toEqual([]);
  });
});
