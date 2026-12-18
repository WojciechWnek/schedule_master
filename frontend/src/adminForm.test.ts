import { describe, expect, it } from "vitest";
import { AdminField, formatValue, fromForm, toForm } from "./adminForm";

const field = (name: string, kind: AdminField["kind"], more: Partial<AdminField> = {}): AdminField => ({
  name, kind, label: name, required: false, in_list: true, sortable: false, filterable: false, ref: null, choices: null, max_length: null, group: null, default: null, edit_only: false, ...more,
});
const fields = [field("name", "text"), field("password", "password"), field("active", "bool", { default: true }), field("shift", "ref", { ref: "shift_types" }),
  field("days", "days"), field("start", "datetime")];

describe("admin forms", () => {
  it("starts a new row from the fields' defaults and leaves empty things out", () => {
    const values = toForm(fields);
    expect(values).toEqual({ name: "", password: "", active: true, shift: null, days: [], start: { date: "", time: "09:00" } });
    expect(fromForm(fields, values)).toEqual({ name: "", active: true, shift: null, days: [], start: null });
  });

  it("keeps the instant of a date and time through the form", () => {
    const start = "2030-01-07T08:30:00+00:00";
    const values = toForm(fields, { id: 1, label: "", refs: {}, values: { name: "A", active: false, shift: 3, days: [1], start } });
    const sent = fromForm(fields, values);
    expect(new Date(sent.start as string).getTime()).toBe(new Date(start).getTime());
    expect(sent).toMatchObject({ name: "A", active: false, shift: 3, days: [1] });
    expect(sent).not.toHaveProperty("password");
  });

  it("shows values in words", () => {
    const row = { id: 1, label: "", values: { active: false, shift: 3, days: [0, 6] }, refs: { shift: ["Late"] } };
    expect(formatValue(fields[2], row)).toBe("No");
    expect(formatValue(fields[3], row)).toBe("Late");
    expect(formatValue(fields[4], row)).toBe("Mon, Sun");
    expect(formatValue(fields[0], row)).toBe("—");
  });
});
