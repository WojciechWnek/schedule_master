import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2, UserCheck, UserX } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { api } from "../api";
import { useAuth } from "../auth";
import AddPersonDialog from "../components/AddPersonDialog";
import ConfirmButton from "../components/ConfirmButton";
import FiltersMenu from "../components/FiltersMenu";
import EditDefaultsDialog from "../components/EditDefaultsDialog";
import IconButton from "../components/IconButton";
import Pager from "../components/Pager";
import { Tooltip, TooltipContent, TooltipTrigger } from "../components/ui/tooltip";
import { DAY_NAMES } from "./Preferences";
import { shiftHours, useShiftTypes } from "../shiftTypes";
import { EmployeeFilters, Limit, activeFilterCount, effectivePrefs, parseFilters, parseLimit, parsePage, toQuery } from "../employees";

export default function Employees() {
  const qc = useQueryClient();
  const { user: me } = useAuth();
  const { data: locations = [] } = useQuery({ queryKey: ["locations"], queryFn: api.locations });
  const shiftTypes = useShiftTypes().data ?? [];
  // Filters and page live in the URL (?q=&shift=&days=&page=&limit=) and the server does the filtering and paging
  // (GET /users/search). Filter changes replace the history entry so typing doesn't fill the back button; changing page pushes one.
  // setSearchParams would re-escape the commas in days, so navigate with the query string as built.
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const go = (query: string, replace: boolean) => navigate({ search: query }, { replace });
  const filters = parseFilters(params);
  const requestedPage = parsePage(params);
  const limit = parseLimit(params);
  const change = (f: Partial<EmployeeFilters>) => go(toQuery({ ...parseFilters(params), ...f }, 1, limit), true);
  const setPage = (n: number) => go(toQuery(filters, n, limit), false);
  const setLimit = (l: Limit) => go(toQuery(filters, 1, l), true);
  // A bare or partial URL is completed, so page and limit are always visible in it.
  useEffect(() => {
    if (params.get("page") !== String(requestedPage) || params.get("limit") !== String(limit)) go(toQuery(filters, requestedPage, limit), true);
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps
  const usersQ = useQuery({
    queryKey: ["users", "directory", filters, requestedPage, limit],
    queryFn: () => api.searchUsers(toQuery(filters, requestedPage, limit)),
    placeholderData: keepPreviousData, // keep the old rows on screen while the next page or filter loads
  });
  const rows = usersQ.data?.items ?? [];
  const total = usersQ.data?.total ?? 0;
  const page = usersQ.data?.page ?? requestedPage; // the server clamps a page past the end
  const pages = usersQ.data?.pages ?? 1;
  const narrowed = filters.search !== "" || activeFilterCount(filters) > 0;

  // The search box is local state so typing is instant; the URL (and so the request) follows 250 ms after the last keystroke.
  const [text, setText] = useState(filters.search);
  useEffect(() => setText(filters.search), [filters.search]); // back/forward, reset or a pasted URL
  useEffect(() => {
    if (text === filters.search) return;
    const t = setTimeout(() => {
      const now = new URLSearchParams(window.location.search);
      go(toQuery({ ...parseFilters(now), search: text }, 1, parseLimit(now)), true);
    }, 250);
    return () => clearTimeout(t);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps
  const locationName = (id: number | null) => locations.find((l) => l.id === id)?.name ?? "—";
  const refresh = () => qc.invalidateQueries({ queryKey: ["users"] });
  const onError = (e: Error) => toast.error(e.message);

  const create = useMutation({
    mutationFn: api.createUser,
    onSuccess: (u) => { toast.success(`Added ${u.name}.`); refresh(); },
    onError,
  });
  const toggle = useMutation({
    mutationFn: (u: { id: number; active: boolean }) => api.updateUser(u.id, { is_active: u.active }),
    onSuccess: (u) => { toast.success(`${u.is_active ? "Activated" : "Deactivated"} ${u.name}.`); refresh(); },
    onError,
  });
  const remove = useMutation({
    mutationFn: (u: { id: number; name: string }) => api.deleteUser(u.id),
    onSuccess: (_, u) => { toast.success(`Deleted ${u.name}.`); refresh(); },
    onError,
  });
  // Row actions are disabled while any of them is in flight, so a double click can't fire twice.
  const rowBusy = toggle.isPending || remove.isPending;

  return (
    <div className="card">
      <div className="page-head">
        <h1>Employees</h1>
        <AddPersonDialog onSave={(person) => create.mutateAsync(person)} />
      </div>
      {usersQ.isError && (
        <div role="alert">
          <p className="error">Couldn't load employees: {usersQ.error.message}</p>
          <button onClick={() => { void usersQ.refetch(); }}>Try again</button>
        </div>
      )}
      {usersQ.isPending && <p className="note" role="status">Loading…</p>}
      <div className="filters" role="search" aria-label="Filter employees">
        <input type="search" aria-label="Search by name or email" placeholder="Search name or email" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
        <FiltersMenu count={activeFilterCount(filters)} onReset={() => change({ shift: "all", days: [] })}>
          <label>Preferred shift
            <select value={String(filters.shift)} onChange={(e) => { const v = e.target.value; change({ shift: v === "all" || v === "none" ? v : +v }); }}>
              <option value="all">All shifts</option>
              {shiftTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              <option value="none">No shift set</option>
            </select>
          </label>
          <fieldset className="chips day-filter"><legend>Preferred days (all of)</legend>
            {DAY_NAMES.map((name, d) => (
              <label key={d} className="chip"><input type="checkbox" checked={filters.days.includes(d)}
                onChange={() => change({ days: filters.days.includes(d) ? filters.days.filter((x) => x !== d) : [...filters.days, d].sort() })} /> {name}</label>
            ))}
          </fieldset>
        </FiltersMenu>
      </div>
      <div className={usersQ.isPlaceholderData ? "table-wrap loading" : "table-wrap"}><table>
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Preferred shift</th><th>Preferred days</th><th>Preferred location</th><th /></tr></thead>
        <tbody>
          {rows.map((u) => {
            // What auto-schedule would use: their own choice, otherwise the manager's default (marked as such).
            const d = u.defaults;
            const { shift: shiftId, days, location } = effectivePrefs(u, d);
            const shiftIndex = shiftTypes.findIndex((t) => t.id === shiftId);
            const shift = shiftTypes[shiftIndex];
            const isDefault = <small className="note default-tag">(default)</small>;
            return (
            <tr key={u.id}>
              <th scope="row">
                <span className="person">
                  <Tooltip>
                    <TooltipTrigger asChild><span className={u.is_active ? "dot on" : "dot"} role="img" aria-label={u.is_active ? "Active" : "Inactive"} tabIndex={0} /></TooltipTrigger>
                    <TooltipContent sideOffset={4}>{u.is_active ? "Active" : "Inactive"}</TooltipContent>
                  </Tooltip>
                  {u.name}
                </span>
              </th><td>{u.email}</td><td>{u.role}</td>
              <td>{shift ? <><span className={`pill shift-${(shiftIndex % 3) + 1}`} title={shiftHours(shift)}>{shift.name}</span>{!u.preferred_shift && isDefault}</> : "—"}</td>
              <td>{days ? <><div className="pills">{days.map((day) => <span key={day} className="pill">{DAY_NAMES[day]}</span>)}</div>{!u.preferred_days && isDefault}</> : "—"}</td>
              <td>{locationName(location)}{location !== null && !u.preferred_location_id && isDefault}</td>
              <td>
                <div className="actions">
                  {u.role === "employee" && <EditDefaultsDialog user={u} defaults={d} locations={locations} shiftTypes={shiftTypes} />}
                  {u.id !== me?.id && <>
                    <IconButton tooltip={u.is_active ? "Deactivate" : "Activate"} disabled={rowBusy} aria-label={`${u.is_active ? "Deactivate" : "Activate"} ${u.name}`} onClick={() => toggle.mutate({ id: u.id, active: !u.is_active })}>
                      {u.is_active ? <UserX aria-hidden="true" /> : <UserCheck aria-hidden="true" />}
                    </IconButton>
                    <ConfirmButton tooltip="Delete" className="danger" disabled={rowBusy} aria-label={`Delete ${u.name}`} destructive title={`Delete ${u.name}?`} confirmLabel="Delete"
                                   description="Their account and all their shifts will be deleted. This cannot be undone." onConfirm={() => remove.mutate(u)}><Trash2 aria-hidden="true" /></ConfirmButton>
                  </>}
                </div>
              </td>
            </tr>
            );
          })}
        </tbody>
      </table></div>
      {usersQ.isSuccess && total === 0 && <p className="note" role="status">{narrowed ? "No employees match these filters." : "No employees yet."}</p>}
      <Pager label="Employees pages" page={page} pages={pages} limit={limit} onPage={setPage} onLimit={setLimit}
             summary={narrowed ? `${total} ${total === 1 ? "person matches" : "people match"}` : `${total} people`} />
    </div>
  );
}
