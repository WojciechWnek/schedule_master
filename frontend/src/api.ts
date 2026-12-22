import { toOffsetISO } from "./dates";
import { EmployeeFilters, Limit, toQuery } from "./employees";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

export type Role = "admin" | "manager" | "employee";
export interface User { id: number; email: string; name: string; role: Role; is_active: boolean; preferred_shift: number | null; preferred_days: number[] | null; preferred_location_ids: number[] | null }
/** Admins can do everything managers can, and have the admin panel besides. */
export const isManager = (user: { role: Role } | null | undefined) => user?.role === "manager" || user?.role === "admin";
/** Manager-only default preferences of one user (edited on the Employees page). */
export interface Defaults { user_id: number; shift: number | null; days: number[] | null; location_ids: number[] | null }
/** One row of the manager's Employees list: the user plus their manager-only defaults. */
export interface EmployeeRow extends User { defaults: Defaults }
export interface EmployeePage { items: EmployeeRow[]; total: number; page: number; pages: number; page_size: number }
/** Row orders of the schedule, sorted by the server: first day worked, name, most shifts, most hours. */
export type RowOrder = "days" | "name" | "shifts" | "hours";
export interface SchedulePage { items: User[]; total: number; page: number; pages: number; page_size: number }
export interface ShiftType { id: number; name: string; start_time: string; end_time: string } // "HH:MM"
export type ShiftTypeInput = Omit<ShiftType, "id">;
export interface Location { id: number; name: string }
export interface Shift { id: number; employee_id: number; start: string; end: string; position: string; published: boolean; warnings: string[] }
export interface ShiftInput { employee_id: number; start: string; end: string; position: string }

/** Whole days someone can't work; both dates ("YYYY-MM-DD") are included. `warnings` is only filled in on creation. */
export interface TimeOff { id: number; user_id: number; start_date: string; end_date: string; note: string; warnings: string[] }
export interface TimeOffInput { user_id?: number; start_date: string; end_date: string; note: string }

export type ScheduleMode = "preferences" | "coverage";
export interface AutoScheduleResult { mode: ScheduleMode; created: Shift[]; skipped: string[]; uncovered: string[] }

export interface CopyWeekResult { created: Shift[]; skipped: string[] }

export class ApiError extends Error {
  constructor(public status: number, message: string, public detail?: unknown) { super(message); }
}

// The token is a tiny external store (React reads it with useSyncExternalStore in auth.tsx), so signing in or out
// here, on a 401, or in another browser tab all update the UI the same way.
let token: string | null = localStorage.getItem("token");
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());
export const getToken = () => token;
export const subscribeToken = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export function setToken(t: string | null) {
  token = t;
  if (t) localStorage.setItem("token", t); else localStorage.removeItem("token");
  notify();
}
// Another tab signed in, out, or switched account (the event never fires in the tab that made the change).
window.addEventListener("storage", (e) => {
  if (e.key === "token" || e.key === null) { token = localStorage.getItem("token"); notify(); }
});

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !(init.body instanceof URLSearchParams)) headers.set("Content-Type", "application/json");
  const res = await fetch(API_URL + path, { ...init, headers });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (res.status === 401 && token && path !== "/auth/login") {
    // The saved token expired or its user was deactivated: drop it so the app falls back to the sign-in flow.
    setToken(null);
  }
  if (!res.ok) {
    const d = data?.detail;
    const msg = typeof d === "string" ? d : d?.message ?? (Array.isArray(d) ? d.map((e: { msg: string }) => e.msg).join("; ") : "Request failed");
    throw new ApiError(res.status, msg, d);
  }
  return data as T;
}

// Downloads need the Authorization header, which a plain link can't send, so fetch the file and hand the blob to the browser.
async function download(kind: "csv" | "ics", from: Date, to: Date): Promise<void> {
  const q = `from=${encodeURIComponent(toOffsetISO(from))}&to=${encodeURIComponent(toOffsetISO(to))}`;
  const res = await fetch(`${API_URL}/shifts/export.${kind}?${q}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (res.status === 401 && token) setToken(null);
  if (!res.ok) {
    const d = (await res.json().catch(() => null))?.detail;
    throw new ApiError(res.status, typeof d === "string" ? d : "Export failed");
  }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = `schedule-${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, "0")}-${String(from.getDate()).padStart(2, "0")}.${kind}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const api = {
  exportShifts: download,
  login: (email: string, password: string) =>
    request<{ access_token: string }>("/auth/login", { method: "POST", body: new URLSearchParams({ username: email, password }) }),
  register: (u: { email: string; name: string; password: string }) =>
    request<User>("/auth/register", { method: "POST", body: JSON.stringify(u) }),
  me: () => request<User>("/auth/me"),
  updateProfile: (name: string) => request<User>("/auth/me", { method: "PATCH", body: JSON.stringify({ name }) }),
  changePassword: (current_password: string, new_password: string) =>
    request<{ access_token: string }>("/auth/change-password", { method: "POST", body: JSON.stringify({ current_password, new_password }) }),
  users: () => request<User[]>("/users"),
  /** One page of the schedule's rows for the week from..to, ordered and paged by the server (GET /users/schedule). */
  scheduleRows: (order: RowOrder, from: Date, to: Date, page: number, limit: Limit, filters: EmployeeFilters) =>
    request<SchedulePage>(`/users/schedule?order=${order}&from=${encodeURIComponent(toOffsetISO(from))}&to=${encodeURIComponent(toOffsetISO(to))}&${toQuery(filters, page, limit)}`),
  createUser: (u: { email: string; name: string; password: string; role: Role }) =>
    request<User>("/users", { method: "POST", body: JSON.stringify(u) }),
  updateUser: (id: number, u: Partial<{ name: string; password: string; role: Role; is_active: boolean }>) =>
    request<User>(`/users/${id}`, { method: "PATCH", body: JSON.stringify(u) }),
  setPreferences: (id: number, p: { shift: number | null; days: number[]; location_ids: number[] }) =>
    request<User>(`/users/${id}/preferences`, { method: "PUT", body: JSON.stringify(p) }),
  /** The Employees list, filtered and paged by the server (see GET /users/search). */
  searchUsers: (query: string) => request<EmployeePage>(`/users/search?${query}`),
  setDefaults: (id: number, d: Omit<Defaults, "user_id">) =>
    request<Defaults>(`/users/${id}/defaults`, { method: "PUT", body: JSON.stringify(d) }),
  shiftTypes: () => request<ShiftType[]>("/shift-types"),
  createShiftType: (t: ShiftTypeInput) => request<ShiftType>("/shift-types", { method: "POST", body: JSON.stringify(t) }),
  updateShiftType: (id: number, t: ShiftTypeInput) => request<ShiftType>(`/shift-types/${id}`, { method: "PUT", body: JSON.stringify(t) }),
  deleteShiftType: (id: number) => request<void>(`/shift-types/${id}`, { method: "DELETE" }),
  locations: () => request<Location[]>("/locations"),
  createLocation: (name: string) => request<Location>("/locations", { method: "POST", body: JSON.stringify({ name }) }),
  renameLocation: (id: number, name: string) =>
    request<Location>(`/locations/${id}`, { method: "PUT", body: JSON.stringify({ name }) }),
  deleteLocation: (id: number) => request<void>(`/locations/${id}`, { method: "DELETE" }),
  deleteUser: (id: number) => request<void>(`/users/${id}`, { method: "DELETE" }),
  shifts: (from: Date, to: Date) =>
    request<Shift[]>(`/shifts?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`),
  createShift: (s: ShiftInput) => request<Shift>("/shifts", { method: "POST", body: JSON.stringify(s) }),
  updateShift: (id: number, s: ShiftInput) => request<Shift>(`/shifts/${id}`, { method: "PUT", body: JSON.stringify(s) }),
  autoSchedule: (weekStart: Date, mode: ScheduleMode) =>
    request<AutoScheduleResult>("/shifts/auto-schedule", { method: "POST", body: JSON.stringify({ week_start: toOffsetISO(weekStart), mode }) }),
  copyWeek: (from: Date, to: Date) =>
    request<CopyWeekResult>("/shifts/copy-week", { method: "POST", body: JSON.stringify({ from_week_start: toOffsetISO(from), to_week_start: toOffsetISO(to) }) }),
  publishWeek: (weekStart: Date, published: boolean) =>
    request<{ changed: number }>("/shifts/publish-week", { method: "POST", body: JSON.stringify({ week_start: toOffsetISO(weekStart), published }) }),
  clearWeek: (weekStart: Date) =>
    request<{ deleted: number }>("/shifts/clear-week", { method: "POST", body: JSON.stringify({ week_start: toOffsetISO(weekStart) }) }),
  /** Employees get their own, managers everyone's; `from`/`to` are "YYYY-MM-DD" and either may be left out. */
  timeOff: (range: { from?: string; to?: string } = {}) => {
    const q = new URLSearchParams(Object.entries(range).filter(([, v]) => v) as [string, string][]).toString();
    return request<TimeOff[]>(`/time-off${q ? `?${q}` : ""}`);
  },
  addTimeOff: (t: TimeOffInput) => request<TimeOff>("/time-off", { method: "POST", body: JSON.stringify(t) }),
  deleteTimeOff: (id: number) => request<void>(`/time-off/${id}`, { method: "DELETE" }),
  deleteShift: (id: number) => request<void>(`/shifts/${id}`, { method: "DELETE" }),
};
