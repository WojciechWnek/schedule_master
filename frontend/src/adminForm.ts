// The shapes of the admin API and the pure helpers that turn a model's field descriptions into a form and back.
import { formatDateTime, formatTime, toDateParam, toOffsetISO } from "./dates";
import { DAY_NAMES } from "./days";

export type FieldKind = "text" | "email" | "password" | "bool" | "choice" | "time" | "datetime" | "days" | "ref" | "refs";
export interface AdminField {
  name: string; label: string; kind: FieldKind; required: boolean; in_list: boolean; sortable: boolean; filterable: boolean;
  ref: string | null; choices: string[] | null; max_length: number | null; group: string | null; default: string | boolean | null; edit_only: boolean;
}
export interface AdminAction { name: string; label: string; destructive: boolean }
export interface AdminModel { name: string; label: string; label_plural: string; count: number; fields: AdminField[]; actions: AdminAction[] }
export type AdminValue = string | number | boolean | number[] | null;
export interface AdminRow { id: number; label: string; values: Record<string, AdminValue>; refs: Record<string, string[]> }
export interface AdminPage { items: AdminRow[]; total: number; page: number; pages: number; page_size: number }
export interface AdminChange { field: string; before: string | null; after: string | null }
export interface AdminLogEntry { id: number; at: string; actor: string; action: string; model: string; object_id: number; label: string; changes: AdminChange[] }
export interface AdminLogPage { items: AdminLogEntry[]; total: number; page: number; pages: number; page_size: number }
export type AdminChoices = Record<string, { id: number; label: string }[]>;

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** A value as the list shows it. */
export function formatValue(field: AdminField, row: AdminRow): string {
  const v = row.values[field.name];
  if (field.ref) return row.refs[field.name]?.join(", ") || "—";
  if (v == null || v === "") return "—";
  if (field.kind === "bool") return v ? "Yes" : "No";
  if (field.kind === "choice") return capitalize(String(v));
  if (field.kind === "datetime") return formatDateTime(String(v));
  if (field.kind === "days") return (v as number[]).map((d) => DAY_NAMES[d]).join(", ");
  return String(v);
}

/** What the form holds: like the row's values, but a date and time are edited as the viewer's local "date" and "time". */
export type FormValue = string | boolean | number | number[] | null | { date: string; time: string };
export type FormValues = Record<string, FormValue>;

export function toForm(fields: AdminField[], row?: AdminRow): FormValues {
  return Object.fromEntries(fields.map((f): [string, FormValue] => {
    const v = row ? row.values[f.name] : f.default;
    if (f.kind === "password") return [f.name, ""];
    if (f.kind === "bool") return [f.name, v === true];
    if (f.kind === "days" || f.kind === "refs") return [f.name, (v as number[] | null) ?? []];
    if (f.kind === "ref") return [f.name, (v as number | null) ?? null];
    if (f.kind === "datetime") {
      const d = row && v ? new Date(String(v)) : null;
      // a new row has no date yet; its default is the time of day
      return [f.name, row && v ? { date: toDateParam(d!), time: formatTime(d!) } : { date: "", time: String(f.default ?? "09:00") }];
    }
    return [f.name, v == null ? "" : String(v)];
  }));
}

export function fromForm(fields: AdminField[], values: FormValues): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const v = values[f.name];
    if (f.kind === "password") { if (v) out[f.name] = v; }
    else if (f.kind === "datetime") {
      const { date, time } = v as { date: string; time: string };
      out[f.name] = date ? toOffsetISO(new Date(`${date}T${time}`)) : null;
    } else if (v !== null || !f.required) out[f.name] = v; // null clears a reference; a missing required one reads "Field required"
  }
  return out;
}
