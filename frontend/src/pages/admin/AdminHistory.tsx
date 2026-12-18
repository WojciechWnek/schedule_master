import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { adminApi, AdminChange, capitalize } from "../../admin";
import Dropdown from "../../components/Dropdown";
import LoadError from "../../components/LoadError";
import Page from "../../components/Page";
import Pager from "../../components/Pager";
import { Button } from "../../components/ui/button";
import { Label } from "../../components/ui/label";
import { Table, Td, Th } from "../../components/ui/table";
import { Loading, Note } from "../../components/ui/typography";
import { formatDateTime } from "../../dates";
import { parseLimit, parsePage } from "../../employees";

const describe = (c: AdminChange) =>
  c.after === null ? c.field : c.before === null ? `${c.field}: ${c.after}` : `${c.field}: ${c.before} → ${c.after}`;

/** Everything done through the admin panel, newest first. */
export default function AdminHistory() {
  const [params, setParams] = useSearchParams();
  const model = params.get("model") ?? "";
  const page = parsePage(params);
  const limit = parseLimit(params);
  const go = (next: { model?: string; page?: number; limit?: typeof limit }) => {
    const q = { model, page: 1, limit, ...next };
    setParams({ ...(q.model && { model: q.model }), page: String(q.page), limit: String(q.limit) });
  };
  const query = `page=${page}&limit=${limit}${model ? `&model=${encodeURIComponent(model)}` : ""}`;
  const log = useQuery({ queryKey: ["admin", "log", query], queryFn: () => adminApi.history(query), placeholderData: keepPreviousData });
  const models = useQuery({ queryKey: ["admin", "models"], queryFn: adminApi.models }).data ?? [];
  const nameOf = (name: string) => models.find((m) => m.name === name)?.label ?? name;
  const total = log.data?.total ?? 0;

  return (
    <Page title="History" actions={<Button asChild variant="outline"><Link to="/admin">All data</Link></Button>}>
      {log.isError && <LoadError message={`Couldn't load the history: ${log.error.message}`} onRetry={() => { void log.refetch(); }} />}
      <div className="my-3 max-w-[260px]">
        <Label>Data
          <Dropdown value={model} onChange={(v) => go({ model: v })} options={[{ value: "", label: "Everything" }, ...models.map((m) => ({ value: m.name, label: m.label_plural }))]} />
        </Label>
      </div>
      {log.isPending && <Loading />}
      <Table wrapClassName={log.isPlaceholderData ? "opacity-55 transition-opacity" : undefined}>
        <thead><tr><Th>When</Th><Th>Who</Th><Th>What</Th><Th>Changes</Th></tr></thead>
        <tbody>
          {log.data?.items.map((e) => (
            <tr key={e.id} className="align-top">
              <Td className="whitespace-nowrap">{formatDateTime(e.at)}</Td>
              <Td className="wrap-anywhere">{e.actor}</Td>
              <Th scope="row" className="wrap-anywhere">
                {capitalize(e.action.replace("_", " "))} {nameOf(e.model).toLowerCase()}{" "}
                {e.action === "delete" ? e.label : <Link className="underline underline-offset-4" to={`/admin/${e.model}/${e.object_id}`}>{e.label}</Link>}
              </Th>
              <Td><ul className="grid gap-0.5 text-sm wrap-anywhere">{e.changes.map((c) => <li key={c.field}>{describe(c)}</li>)}</ul></Td>
            </tr>
          ))}
        </tbody>
      </Table>
      {log.isSuccess && total === 0 && <Note role="status">Nothing has been changed here yet.</Note>}
      <Pager label="History pages" page={log.data?.page ?? page} pages={log.data?.pages ?? 1} limit={limit}
             onPage={(n) => go({ page: n })} onLimit={(l) => go({ limit: l })} summary={`${total} ${total === 1 ? "change" : "changes"}`} />
    </Page>
  );
}
