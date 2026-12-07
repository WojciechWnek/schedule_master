import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { FormEvent, useState } from "react";
import { toast } from "sonner";
import { api } from "../api";
import ConfirmButton from "../components/ConfirmButton";
import RenameButton from "../components/RenameButton";

/** Manager-only list of locations that employees can pick as a preference. */
export default function Locations() {
  const qc = useQueryClient();
  const { data: locations = [] } = useQuery({ queryKey: ["locations"], queryFn: api.locations });
  const [name, setName] = useState("");
  const refresh = () => { qc.invalidateQueries({ queryKey: ["locations"] }); qc.invalidateQueries({ queryKey: ["users"] }); qc.invalidateQueries({ queryKey: ["defaults"] }); };
  const onError = (e: Error) => toast.error(e.message);

  const create = useMutation({ mutationFn: api.createLocation, onSuccess: (l) => { setName(""); toast.success(`Added ${l.name}.`); refresh(); }, onError });
  const rename = useMutation({ mutationFn: (l: { id: number; name: string }) => api.renameLocation(l.id, l.name), onSuccess: (l) => { toast.success(`Renamed to ${l.name}.`); refresh(); }, onError });
  const remove = useMutation({ mutationFn: (l: { id: number; name: string }) => api.deleteLocation(l.id), onSuccess: (_, l) => { toast.success(`Deleted ${l.name}.`); refresh(); }, onError });

  const submit = (e: FormEvent) => { e.preventDefault(); create.mutate(name); };

  return (
    <>
      <h2>Locations</h2>
      <div className="table-wrap"><table>
        <thead><tr><th>Name</th><th /></tr></thead>
        <tbody>
          {locations.map((l) => (
            <tr key={l.id}>
              <td>{l.name}</td>
              <td>
                <div className="actions">
                  <RenameButton title="Rename location" name={l.name} onRename={(n) => rename.mutate({ id: l.id, name: n })} />
                  <ConfirmButton tooltip="Delete" aria-label={`Delete ${l.name}`} className="danger" destructive title={`Delete ${l.name}?`} confirmLabel="Delete"
                                 description="Employees who preferred it will have no location preference." onConfirm={() => remove.mutate(l)}><Trash2 aria-hidden="true" /></ConfirmButton>
                </div>
              </td>
            </tr>
          ))}
          {locations.length === 0 && <tr><td colSpan={2}>No locations yet.</td></tr>}
        </tbody>
      </table></div>
      <form className="form-row" style={{ marginTop: 12 }} onSubmit={submit}>
        <input placeholder="New location" value={name} onChange={(e) => setName(e.target.value)} required />
        <button className="primary">Add location</button>
      </form>
    </>
  );
}
