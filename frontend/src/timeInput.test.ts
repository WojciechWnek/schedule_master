import { describe, expect, it } from "vitest";
import { HALF_HOURS } from "./components/TimeInput";

describe("HALF_HOURS", () => {
  it("covers the day in 30-minute steps on the 24-hour clock", () => {
    expect(HALF_HOURS).toHaveLength(48);
    expect(HALF_HOURS[0]).toBe("00:00");
    expect(HALF_HOURS[1]).toBe("00:30");
    expect(HALF_HOURS[47]).toBe("23:30");
  });
});
