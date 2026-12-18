import { cn } from "cn";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { UserCheck, UserX } from "lucide-react";
import { ReactNode, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { api } from "../api";
import { useAuth } from "../auth";
import AddPersonDialog from "../components/AddPersonDialog";
import DeleteButton from "../components/DeleteButton";
import LoadError from "../components/LoadError";
import Page from "../components/Page";
import RowActions from "../components/RowActions";
import EditDefaultsDialog from "../components/EditDefaultsDialog";
import Hint from "../components/Hint";
import IconButton from "../components/IconButton";
import Pager from "../components/Pager";
import PeopleFilters from "../components/PeopleFilters";
import { DAY_NAMES } from "../days";
import { useLocations } from "../locations";
import { shiftHours, shiftTone, useShiftTypes } from "../shiftTypes";
import { EmployeeFilters, Limit, activeFilterCount, effectivePrefs, parseFilters, parseLimit, parsePage, toQuery } from "../employees";
import { Pill, PillTone } from "../components/ui/pill";
import SetByManager from "../components/SetByManager";
import { Table, Td, Th } from "../components/ui/table";
import { Truncate } from "../components/ui/truncate";
import { Loading, Note } from "../components/ui/typography";

/** One value in the table, carrying the manager mark inside when a manager set it. */
function ValuePill({ byManager, tone, title, children }: { byManager: boolean; tone?: PillTone; title?: string; children: ReactNode }) {
  // the title sits on the text, so hovering the mark shows only the mark's own tooltip
  return <Pill tone={tone} className="inline-flex items-center gap-1"><Truncate className="max-w-[120px]" title={title ?? String(children)}>{children}</Truncate>{byManager && <SetByManager />}</Pill>;
}

/**
 * Which of a list's values to mark: none unless a manager set the list; then those the person didn't prefer, or all of
 * them when the manager only took some away.
 */
function marked<T>(set: T[] | null | undefined, own: T[] | null): (value: T) => boolean {
  if (!set) return () => false;
  const added = set.filter((v) => !own?.includes(v));
  return (v) => added.length === 0 || added.includes(v);
}

export default function Employees() {
  const qc = useQueryClient();
  const { user: me } = useAuth();
  const { data: locations = [] } = useLocations();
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

  const locationName = (id: number) => locations.find((l) => l.id === id)?.name ?? "—";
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
    <Page title="Employees" actions={<AddPersonDialog onSave={(person) => create.mutateAsync(person)} />}>
      {usersQ.isError && <LoadError message={`Couldn't load employees: ${usersQ.error.message}`} onRetry={() => { void usersQ.refetch(); }} />}
      {usersQ.isPending && <Loading />}
      <PeopleFilters filters={filters} onChange={change} />
      <Table wrapClassName={usersQ.isPlaceholderData ? "opacity-55 transition-opacity" : undefined}>
        <thead><tr><Th>Name</Th><Th>Email</Th><Th>Role</Th><Th>Set shift</Th><Th>Set days</Th><Th>Set locations</Th><Th /></tr></thead>
        <tbody>
          {rows.map((u) => {
            // What auto-schedule would use: what a manager set (marked as such), otherwise their own choice.
            const d = u.defaults;
            const { shift: shiftId, days, locations: placeIds } = effectivePrefs(u, d);
            const shiftIndex = shiftTypes.findIndex((t) => t.id === shiftId);
            const shift = shiftTypes[shiftIndex];
            const dayMarked = marked(d?.days, u.preferred_days);
            const placeMarked = marked(d?.location_ids, u.preferred_location_ids);
            return (
            <tr key={u.id}>
              <Th scope="row">
                <span className="inline-flex items-center gap-2">
                  <Hint label={u.is_active ? "Active" : "Inactive"} className={cn("size-[9px]", u.is_active ? "bg-success" : "bg-muted-foreground")} />
                  <Truncate className="max-w-[180px]">{u.name}</Truncate>
                </span>
              </Th><Td><Truncate className="max-w-[230px]">{u.email}</Truncate></Td><Td>{u.role}</Td>
              <Td>{shift ? <ValuePill byManager={d?.shift != null} tone={shiftTone(shiftIndex)} title={`${shift.name}, ${shiftHours(shift)}`}>{shift.name}</ValuePill> : "—"}</Td>
              <Td>{days ? <div className="flex max-w-[300px] flex-wrap gap-1.5">{days.map((day) => <ValuePill key={day} byManager={dayMarked(day)}>{DAY_NAMES[day]}</ValuePill>)}</div> : "—"}</Td>
              <Td>{placeIds ? <div className="flex max-w-[180px] flex-wrap gap-1.5">{placeIds.map((id) => <ValuePill key={id} byManager={placeMarked(id)}>{locationName(id)}</ValuePill>)}</div> : "—"}</Td>
              <Td>
                <RowActions>
                  {u.role === "employee" && <EditDefaultsDialog user={u} defaults={d} shiftTypes={shiftTypes} />}
                  {u.id !== me?.id && (u.role !== "admin" || me?.role === "admin") && <>
                    <IconButton tooltip={u.is_active ? "Deactivate" : "Activate"} disabled={rowBusy} aria-label={`${u.is_active ? "Deactivate" : "Activate"} ${u.name}`} onClick={() => toggle.mutate({ id: u.id, active: !u.is_active })}>
                      {u.is_active ? <UserX aria-hidden="true" /> : <UserCheck aria-hidden="true" />}
                    </IconButton>
                    <DeleteButton name={u.name} disabled={rowBusy} description="Their account and all their shifts will be deleted. This cannot be undone." onConfirm={() => remove.mutate(u)} />
                  </>}
                </RowActions>
              </Td>
            </tr>
            );
          })}
        </tbody>
      </Table>
      {usersQ.isSuccess && total === 0 && <Note role="status">{narrowed ? "No employees match these filters." : "No employees yet."}</Note>}
      <Pager label="Employees pages" page={page} pages={pages} limit={limit} onPage={setPage} onLimit={setLimit}
             summary={`${total} ${narrowed ? "matching " : ""}${total === 1 ? "person" : "people"}`} />
    </Page>
  );
}
