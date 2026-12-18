import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { adminApi, AdminChoices, AdminModel, AdminRow, FormValue, fromForm, toForm } from "../../admin";
import ConfirmButton from "../../components/ConfirmButton";
import FormCard from "../../components/FormCard";
import LoadError from "../../components/LoadError";
import Page from "../../components/Page";
import { Button } from "../../components/ui/button";
import { Heading, Loading, Title } from "../../components/ui/typography";
import AdminInput from "./AdminFields";
import { useAdminModel } from "./useAdminModel";

type Row = AdminRow & { related: string[] };

function Editor({ model, choices, row }: { model: AdminModel; choices: AdminChoices; row?: Row }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [values, setValues] = useState(() => toForm(model.fields, row));
  const list = `/admin/${model.name}`;
  const fields = model.fields.filter((f) => row || !f.edit_only);
  const noun = model.label.toLowerCase();

  // the panel can change anything, the signed-in user included, so nothing cached is trusted afterwards
  const done = (message: string) => { toast.success(message); navigate(list); void qc.invalidateQueries(); };
  const save = useMutation({
    mutationFn: () => adminApi.save(model.name, row && String(row.id), fromForm(fields, values)),
    onSuccess: (saved) => done(`Saved ${noun} ${saved.label}.`),
  });
  const remove = useMutation({
    mutationFn: () => adminApi.remove(model.name, row!.id),
    onSuccess: () => done(`Deleted ${noun} ${row!.label}.`),
    onError: (e) => toast.error(e.message),
  });

  const change = (name: string, value: FormValue) => setValues((old) => {
    const next = { ...old, [name]: value };
    // most shifts end the day they start, so an untouched end date follows the start date
    const end = next.end as { date: string; time: string } | undefined;
    if (name === "start" && end && !end.date) next.end = { ...end, date: (value as { date: string }).date };
    return next;
  });

  const groups = [...new Set(fields.map((f) => f.group))];
  return (
    <FormCard
      className="mx-auto max-w-[560px]"
      header={<Title className="wrap-anywhere">{row ? `Edit ${noun}` : `Add ${noun}`}</Title>}
      onSubmit={() => save.mutate()}
      error={save.error?.message}
      submitLabel="Save"
      busyLabel="Saving…"
      busy={save.isPending || remove.isPending}
      footer={
        <div className="flex flex-wrap justify-between gap-2">
          <Button asChild variant="outline"><Link to={list}>Cancel</Link></Button>
          {row && (
            <ConfirmButton variant="danger" destructive title={`Delete ${noun} ${row.label}?`} confirmLabel="Delete"
                           description={[...row.related, "This cannot be undone"].join(". ") + "."} disabled={remove.isPending} onConfirm={() => remove.mutate()}>
              Delete
            </ConfirmButton>
          )}
        </div>
      }
    >
      {groups.map((group) => (
        <div key={group ?? ""} className="grid gap-3.5">
          {group && <Heading className="mt-3 mb-0">{group}</Heading>}
          {fields.filter((f) => f.group === group).map((f) => (
            <AdminInput key={f.name} field={f} value={values[f.name]} choices={choices} creating={!row} onChange={(v) => change(f.name, v)} />
          ))}
        </div>
      ))}
    </FormCard>
  );
}

/** Add a record, or edit and delete one. */
export default function AdminForm() {
  const { model: name = "", id } = useParams();
  const { model, choices, error } = useAdminModel(name);
  const row = useQuery({ queryKey: ["admin", "row", name, id], queryFn: () => adminApi.read(name, id!), enabled: !!id, gcTime: 0 });
  const failed = error ?? row.error?.message;
  if (failed) return <Page title="Admin"><LoadError message={failed} actions={<Button asChild variant="outline"><Link to="/admin">All data</Link></Button>} /></Page>;
  if (!model || (id && !row.data)) return <Page title="Admin"><Loading /></Page>;
  return <Editor key={`${name}/${id ?? "add"}`} model={model} choices={choices} row={row.data} />;
}
