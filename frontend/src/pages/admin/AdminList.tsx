import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { adminApi, AdminChoices, AdminField, capitalize, formatValue } from "../../admin";
import ConfirmButton from "../../components/ConfirmButton";
import Dropdown from "../../components/Dropdown";
import { TextField } from "../../components/Field";
import FiltersMenu from "../../components/FiltersMenu";
import LoadError from "../../components/LoadError";
import Page from "../../components/Page";
import Pager from "../../components/Pager";
import SearchInput from "../../components/SearchInput";
import { Button } from "../../components/ui/button";
import { Label } from "../../components/ui/label";
import { Table, Td, Th } from "../../components/ui/table";
import { Truncate } from "../../components/ui/truncate";
import { Loading, Note } from "../../components/ui/typography";
import { parseLimit, parsePage } from "../../employees";
import { useAdminModel } from "./useAdminModel";

function filterOptions(field: AdminField, choices: AdminChoices) {
  const any = { value: "", label: "Any" };
  if (field.kind === "bool") return [any, { value: "true", label: "Yes" }, { value: "false", label: "No" }];
  if (field.kind === "choice") return [any, ...(field.choices ?? []).map((c) => ({ value: c, label: capitalize(c) }))];
  return [any, ...(choices[field.ref!] ?? []).map((c) => ({ value: String(c.id), label: c.label })), ...(field.required ? [] : [{ value: "none", label: "None" }])];
}

const CHECK = "size-4 cursor-pointer accent-ink";

/** One model's rows. Search, filters, sort and page live in the URL and the server applies them. */
export default function AdminList() {
  const { model: name = "" } = useParams();
  const { model, error, choices } = useAdminModel(name);
  const [params, setParams] = useSearchParams();
  const page = parsePage(params);
  const limit = parseLimit(params);

  /** Changing what is listed goes back to page 1 and doesn't fill the history; turning a page does. */
  const change = (changes: Record<string, string>, replace = true) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries({ page: "1", ...changes })) {
      if (value) next.set(key, value); else next.delete(key);
    }
    setParams(next, { replace });
  };
  useEffect(() => {
    if (params.get("page") !== String(page) || params.get("limit") !== String(limit)) change({ page: String(page), limit: String(limit) });
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps

  const query = new URLSearchParams(params);
  query.set("page", String(page));
  query.set("limit", String(limit));
  const rows = useQuery({
    queryKey: ["admin", "rows", name, query.toString()],
    queryFn: () => adminApi.list(name, query.toString()),
    placeholderData: (old, oldQuery) => (oldQuery?.queryKey[2] === name ? keepPreviousData(old) : undefined),
  });

  // Chosen rows belong to the list as it is shown: searching, filtering or turning the page starts over.
  const shown = `${name}?${query}`;
  const [selection, setSelection] = useState<{ of: string; ids: number[] }>({ of: "", ids: [] });
  const onPage = rows.data?.items.map((r) => r.id) ?? [];
  const chosen = selection.of === shown ? selection.ids.filter((id) => onPage.includes(id)) : [];
  const choose = (ids: number[]) => setSelection({ of: shown, ids });
  const qc = useQueryClient();
  const act = useMutation({
    mutationFn: ({ action }: { action: string; label: string }) => adminApi.bulk(name, action, chosen),
    onSuccess: ({ changed }, { label }) => { toast.success(`${label}: ${changed} done.`); choose([]); void qc.invalidateQueries(); },
    onError: (e) => toast.error(e.message),
  });

  if (error) return <Page title="Admin"><LoadError message={error} /></Page>;
  if (!model) return <Page title="Admin"><Loading /></Page>;

  const columns = model.fields.filter((f) => f.in_list);
  const filterable = model.fields.filter((f) => f.filterable);
  const dated = model.fields.some((f) => f.name === "start" && f.kind === "datetime");
  const filterNames = [...filterable.map((f) => f.name), ...(dated ? ["from", "to"] : [])];
  const applied = filterNames.filter((f) => params.has(f)).length;
  const narrowed = applied > 0 || params.has("q");
  const sort = params.get("sort") ?? "";
  const total = rows.data?.total ?? 0;
  const noun = (total === 1 ? model.label : model.label_plural).toLowerCase();
  const picked = `${chosen.length} ${(chosen.length === 1 ? model.label : model.label_plural).toLowerCase()}`;

  return (
    <Page title={model.label_plural} actions={
      <div className="flex gap-2">
        <Button asChild variant="outline"><Link to="/admin">All data</Link></Button>
        <Button asChild><Link to={`/admin/${name}/add`}>Add {model.label.toLowerCase()}</Link></Button>
      </div>
    }>
      {rows.isError && <LoadError message={`Couldn't load ${model.label_plural.toLowerCase()}: ${rows.error.message}`} onRetry={() => { void rows.refetch(); }} />}
      <div className="my-3 flex flex-wrap items-center gap-2.5" role="search" aria-label={`Filter ${model.label_plural.toLowerCase()}`}>
        <SearchInput key={name} label={`Search ${model.label_plural.toLowerCase()}`} placeholder={`Search ${model.label_plural.toLowerCase()}`} value={params.get("q") ?? ""} onChange={(q) => change({ q })} />
        {filterNames.length > 0 && (
          <FiltersMenu count={applied} onReset={() => change(Object.fromEntries(filterNames.map((f) => [f, ""])))}>
            {filterable.map((f) => (
              <Label key={f.name}>{f.label}
                <Dropdown value={params.get(f.name) ?? ""} onChange={(v) => change({ [f.name]: v })} options={filterOptions(f, choices)} />
              </Label>
            ))}
            {dated && <>
              <TextField label="Starting from" type="date" value={params.get("from") ?? ""} onValueChange={(from) => change({ from })} />
              <TextField label="Starting up to" type="date" value={params.get("to") ?? ""} onValueChange={(to) => change({ to })} />
            </>}
          </FiltersMenu>
        )}
      </div>
      {rows.isPending && <Loading />}
      {chosen.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center gap-2" role="group" aria-label="Actions on the chosen rows">
          <span className="text-sm text-muted-foreground" role="status">{picked} chosen</span>
          {model.actions.map((a) => (
            <ConfirmButton key={a.name} variant={a.destructive ? "danger" : "outline"} destructive={a.destructive} disabled={act.isPending}
                           title={`${a.label}: ${picked}?`} confirmLabel={a.label}
                           description={a.destructive ? "Anything that belongs to them goes too (a person's shifts, for example). This cannot be undone." : "This applies to every chosen row."}
                           onConfirm={() => act.mutate({ action: a.name, label: a.label })}>
              {a.label}
            </ConfirmButton>
          ))}
        </div>
      )}
      <Table wrapClassName={rows.isPlaceholderData ? "opacity-55 transition-opacity" : undefined}>
        <thead>
          <tr>
            <Th className="w-8">
              <input type="checkbox" className={CHECK} aria-label="Choose all on this page" disabled={!onPage.length}
                     checked={onPage.length > 0 && chosen.length === onPage.length} onChange={(e) => choose(e.target.checked ? onPage : [])} />
            </Th>
            {columns.map((f) => (
              <Th key={f.name} aria-sort={sort === f.name ? "ascending" : sort === `-${f.name}` ? "descending" : undefined}>
                {f.sortable
                  ? <button type="button" className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground" onClick={() => change({ sort: sort === f.name ? `-${f.name}` : f.name })}>
                      {f.label}
                      {sort === f.name && <ArrowUp className="size-3.5" aria-hidden="true" />}
                      {sort === `-${f.name}` && <ArrowDown className="size-3.5" aria-hidden="true" />}
                    </button>
                  : f.label}
              </Th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.data?.items.map((row) => (
            <tr key={row.id}>
              <Td className="w-8">
                <input type="checkbox" className={CHECK} aria-label={`Choose ${row.label}`} checked={chosen.includes(row.id)}
                       onChange={(e) => choose(e.target.checked ? [...chosen, row.id] : chosen.filter((id) => id !== row.id))} />
              </Td>
              {columns.map((f, i) => i === 0
                // the first column names the row and opens it
                ? <Th key={f.name} scope="row"><Link className="underline underline-offset-4" to={`/admin/${name}/${row.id}`}><Truncate className="max-w-[220px]">{formatValue(f, row)}</Truncate></Link></Th>
                : <Td key={f.name}><Truncate className="max-w-[220px]">{formatValue(f, row)}</Truncate></Td>)}
            </tr>
          ))}
        </tbody>
      </Table>
      {rows.isSuccess && total === 0 && <Note role="status">{narrowed ? "Nothing matches the search and filters." : `No ${model.label_plural.toLowerCase()} yet.`}</Note>}
      <Pager label={`${model.label_plural} pages`} page={rows.data?.page ?? page} pages={rows.data?.pages ?? 1} limit={limit}
             onPage={(n) => change({ page: String(n) }, false)} onLimit={(l) => change({ limit: String(l) })} summary={`${total} ${narrowed ? "matching " : ""}${noun}`} />
    </Page>
  );
}
