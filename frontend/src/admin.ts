// The admin panel's API.
import type { AdminChoices, AdminLogPage, AdminModel, AdminPage, AdminRow } from "./adminForm";
import { request } from "./api";

export * from "./adminForm";

export const adminApi = {
  models: () => request<AdminModel[]>("/admin"),
  history: (query: string) => request<AdminLogPage>(`/admin/log?${query}`),
  choices: () => request<AdminChoices>("/admin/choices"),
  /** `query` is the page's own query string; the viewer's offset is added so date filters mean their days. */
  list: (model: string, query: string) => request<AdminPage>(`/admin/${model}?${query}&tz=${-new Date().getTimezoneOffset()}`),
  read: (model: string, id: string) => request<AdminRow & { related: string[] }>(`/admin/${model}/${id}`),
  save: (model: string, id: string | undefined, data: Record<string, unknown>) =>
    request<AdminRow>(id ? `/admin/${model}/${id}` : `/admin/${model}`, { method: id ? "PUT" : "POST", body: JSON.stringify(data) }),
  bulk: (model: string, action: string, ids: number[]) =>
    request<{ changed: number }>(`/admin/${model}/bulk`, { method: "POST", body: JSON.stringify({ action, ids }) }),
  remove: (model: string, id: number) => request<void>(`/admin/${model}/${id}`, { method: "DELETE" }),
};
