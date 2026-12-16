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
import { shiftHours, useShiftTypes } from "../shiftTypes";
import { EmployeeFilters, Limit, Source, activeFilterCount, dayTags, effectivePrefs, locationTags, parseFilters, parseLimit, parsePage, toQuery } from "../employees";
import { Pill, PillTone } from "../components/ui/pill";
import { Table, Td, Th } from "../components/ui/table";
import { Loading, Note } from "../components/ui/typography";

// The shift colours follow the order of the shift types.
const SHIFT_TONES: PillTone[] = ["light", "dark", "orange"];
const SOURCE_TITLE: Record<Source, string> = { preferred: "Preferred by the employee", assigned: "Assigned by a manager" };

/** A pill coloured (and described, for those who can't see colour) by whose choice it is. */
function SourcePill({ source, children }: { source: Source; children: ReactNode }) {
  return <Pill tone={source} title={SOURCE_TITLE[source]}>{children}<span className="sr-only"> ({SOURCE_TITLE[source]})</span></Pill>;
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
        <thead><tr><Th>Name</Th><Th>Email</Th><Th>Role</Th><Th>Preferred shift</Th><Th>Preferred days</Th><Th>Preferred location</Th><Th /></tr></thead>
        <tbody>
          {rows.map((u) => {
            // Shift shows what auto-schedule would use; days and location show both choices, coloured by whose they are.
            const d = u.defaults;
            const { shift: shiftId } = effectivePrefs(u, d);
            const days = dayTags(u.preferred_days, d.days);
            const places = locationTags(u.preferred_location_id, d.location_id);
            const shiftIndex = shiftTypes.findIndex((t) => t.id === shiftId);
            const shift = shiftTypes[shiftIndex];
            const isDefault = <small className="block text-xs text-muted-foreground">(default)</small>;
            return (
            <tr key={u.id}>
              <Th scope="row">
                <span className="inline-flex items-center gap-2">
                  <Hint label={u.is_active ? "Active" : "Inactive"} className={cn("size-[9px]", u.is_active ? "bg-success" : "bg-muted-foreground")} />
                  {u.name}
                </span>
              </Th><Td>{u.email}</Td><Td>{u.role}</Td>
              <Td>{shift ? <><Pill tone={SHIFT_TONES[shiftIndex % 3]} title={shiftHours(shift)}>{shift.name}</Pill>{!u.preferred_shift && isDefault}</> : "—"}</Td>
              <Td>{days.length ? <div className="flex gap-1">{days.map((t) => <SourcePill key={t.day} source={t.source}>{DAY_NAMES[t.day]}</SourcePill>)}</div> : "—"}</Td>
              <Td>{places.length ? <div className="flex gap-1">{places.map((t) => <SourcePill key={t.id} source={t.source}>{locationName(t.id)}</SourcePill>)}</div> : "—"}</Td>
              <Td>
                <RowActions>
                  {u.role === "employee" && <EditDefaultsDialog user={u} defaults={d} shiftTypes={shiftTypes} />}
                  {u.id !== me?.id && <>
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
