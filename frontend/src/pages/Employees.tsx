import { cn } from "cn";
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
import Dropdown from "../components/Dropdown";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Chip } from "../components/ui/chip";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Table, Td, Th } from "../components/ui/table";
import { ErrorText, Note, Title } from "../components/ui/typography";

// Read-only value tags; the shift colours follow the order of the shift types.
const PILL = "inline-block rounded-full border px-[7px] py-px text-[13px] whitespace-nowrap";
const PILL_SHIFT = ["border-shift-edge bg-shift", "border-ink bg-ink text-sheet", "border-signal bg-signal-bg"];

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
    <Card>
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-4">
        <Title>Employees</Title>
        <AddPersonDialog onSave={(person) => create.mutateAsync(person)} />
      </div>
      {usersQ.isError && (
        <div role="alert">
          <ErrorText>Couldn't load employees: {usersQ.error.message}</ErrorText>
          <Button variant="outline" onClick={() => { void usersQ.refetch(); }}>Try again</Button>
        </div>
      )}
      {usersQ.isPending && <Note role="status">Loading…</Note>}
      <div className="my-3 flex flex-wrap items-center gap-2.5" role="search" aria-label="Filter employees">
        <Input type="search" className="max-w-[420px] min-w-0 flex-[1_1_320px]" aria-label="Search by name or email" placeholder="Search name or email" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
        <FiltersMenu count={activeFilterCount(filters)} onReset={() => change({ shift: "all", days: [] })}>
          <Label>Preferred shift
            <Dropdown value={String(filters.shift)} onChange={(v) => change({ shift: v === "all" || v === "none" ? v : +v })}
                      options={[{ value: "all", label: "All shifts" }, ...shiftTypes.map((t) => ({ value: String(t.id), label: t.name })), { value: "none", label: "No shift set" }]} />
          </Label>
          <fieldset className="flex flex-wrap gap-1.5"><legend className="mb-1.5 text-sm text-muted-foreground">Preferred days (all of)</legend>
            {DAY_NAMES.map((name, d) => (
              <Chip key={d} className="px-2.5 py-1.5 text-sm" type="checkbox" checked={filters.days.includes(d)}
                    onChange={() => change({ days: filters.days.includes(d) ? filters.days.filter((x) => x !== d) : [...filters.days, d].sort() })}>{name}</Chip>
            ))}
          </fieldset>
        </FiltersMenu>
      </div>
      <Table wrapClassName={usersQ.isPlaceholderData ? "opacity-55 transition-opacity" : undefined}>
        <thead><tr><Th>Name</Th><Th>Email</Th><Th>Role</Th><Th>Preferred shift</Th><Th>Preferred days</Th><Th>Preferred location</Th><Th /></tr></thead>
        <tbody>
          {rows.map((u) => {
            // What auto-schedule would use: their own choice, otherwise the manager's default (marked as such).
            const d = u.defaults;
            const { shift: shiftId, days, location } = effectivePrefs(u, d);
            const shiftIndex = shiftTypes.findIndex((t) => t.id === shiftId);
            const shift = shiftTypes[shiftIndex];
            const isDefault = <small className="block text-xs text-muted-foreground">(default)</small>;
            return (
            <tr key={u.id}>
              <Th scope="row">
                <span className="inline-flex items-center gap-2">
                  <Tooltip>
                    <TooltipTrigger asChild><span className={cn("size-[9px] flex-none cursor-default rounded-full", u.is_active ? "bg-success" : "bg-muted-foreground")} role="img" aria-label={u.is_active ? "Active" : "Inactive"} tabIndex={0} /></TooltipTrigger>
                    <TooltipContent sideOffset={4}>{u.is_active ? "Active" : "Inactive"}</TooltipContent>
                  </Tooltip>
                  {u.name}
                </span>
              </Th><Td>{u.email}</Td><Td>{u.role}</Td>
              <Td>{shift ? <><span className={cn(PILL, PILL_SHIFT[shiftIndex % 3])} title={shiftHours(shift)}>{shift.name}</span>{!u.preferred_shift && isDefault}</> : "—"}</Td>
              <Td>{days ? <><div className="flex gap-1">{days.map((day) => <span key={day} className={PILL}>{DAY_NAMES[day]}</span>)}</div>{!u.preferred_days && isDefault}</> : "—"}</Td>
              <Td>{locationName(location)}{location !== null && !u.preferred_location_id && isDefault}</Td>
              <Td>
                <div className="flex items-center gap-2">
                  {u.role === "employee" && <EditDefaultsDialog user={u} defaults={d} locations={locations} shiftTypes={shiftTypes} />}
                  {u.id !== me?.id && <>
                    <IconButton tooltip={u.is_active ? "Deactivate" : "Activate"} disabled={rowBusy} aria-label={`${u.is_active ? "Deactivate" : "Activate"} ${u.name}`} onClick={() => toggle.mutate({ id: u.id, active: !u.is_active })}>
                      {u.is_active ? <UserX aria-hidden="true" /> : <UserCheck aria-hidden="true" />}
                    </IconButton>
                    <ConfirmButton tooltip="Delete" variant="danger" disabled={rowBusy} aria-label={`Delete ${u.name}`} destructive title={`Delete ${u.name}?`} confirmLabel="Delete"
                                   description="Their account and all their shifts will be deleted. This cannot be undone." onConfirm={() => remove.mutate(u)}><Trash2 aria-hidden="true" /></ConfirmButton>
                  </>}
                </div>
              </Td>
            </tr>
            );
          })}
        </tbody>
      </Table>
      {usersQ.isSuccess && total === 0 && <Note role="status">{narrowed ? "No employees match these filters." : "No employees yet."}</Note>}
      <Pager label="Employees pages" page={page} pages={pages} limit={limit} onPage={setPage} onLimit={setLimit}
             summary={`${total} ${narrowed ? "matching " : ""}${total === 1 ? "person" : "people"}`} />
    </Card>
  );
}
