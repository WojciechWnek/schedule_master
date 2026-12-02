const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

export type Role = "manager" | "employee";
export interface User { id: number; email: string; name: string; role: Role; is_active: boolean; preferred_shift: 1 | 2 | null; preferred_days: number[] | null; preferred_location_id: number | null }
export interface Location { id: number; name: string }
export interface Shift { id: number; employee_id: number; start: string; end: string; position: string; warnings: string[] }
export interface ShiftInput { employee_id: number; start: string; end: string; position: string }

export type ScheduleMode = "preferences" | "coverage";
export interface AutoScheduleResult { mode: ScheduleMode; created: Shift[]; skipped: string[]; uncovered: string[] }

export class ApiError extends Error {
  constructor(public status: number, message: string, public detail?: unknown) { super(message); }
}

let token: string | null = localStorage.getItem("token");
export const getToken = () => token;
export function setToken(t: string | null) {
  token = t;
  if (t) localStorage.setItem("token", t); else localStorage.removeItem("token");
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !(init.body instanceof URLSearchParams)) headers.set("Content-Type", "application/json");
  const res = await fetch(API_URL + path, { ...init, headers });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const d = data?.detail;
    const msg = typeof d === "string" ? d : d?.message ?? (Array.isArray(d) ? d.map((e: { msg: string }) => e.msg).join("; ") : "Request failed");
    throw new ApiError(res.status, msg, d);
  }
  return data as T;
}

export const api = {
  login: (email: string, password: string) =>
    request<{ access_token: string }>("/auth/login", { method: "POST", body: new URLSearchParams({ username: email, password }) }),
  register: (u: { email: string; name: string; password: string }) =>
    request<User>("/auth/register", { method: "POST", body: JSON.stringify(u) }),
  me: () => request<User>("/auth/me"),
  users: () => request<User[]>("/users"),
  createUser: (u: { email: string; name: string; password: string; role: Role }) =>
    request<User>("/users", { method: "POST", body: JSON.stringify(u) }),
  updateUser: (id: number, u: Partial<{ name: string; password: string; role: Role; is_active: boolean }>) =>
    request<User>(`/users/${id}`, { method: "PATCH", body: JSON.stringify(u) }),
  setPreferences: (id: number, p: { shift: 1 | 2; days: number[]; location_id: number | null }) =>
    request<User>(`/users/${id}/preferences`, { method: "PUT", body: JSON.stringify(p) }),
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
    request<AutoScheduleResult>("/shifts/auto-schedule", { method: "POST", body: JSON.stringify({ week_start: weekStart.toISOString(), mode }) }),
  deleteShift: (id: number) => request<void>(`/shifts/${id}`, { method: "DELETE" }),
};
