import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useState } from "react";
import { api } from "../api";

/** Manager-only list of locations that employees can pick as a preference. */
export default function Locations() {
  const qc = useQueryClient();
  const { data: locations = [] } = useQuery({ queryKey: ["locations"], queryFn: api.locations });
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const refresh = () => { qc.invalidateQueries({ queryKey: ["locations"] }); qc.invalidateQueries({ queryKey: ["users"] }); };
  const onError = (e: Error) => setError(e.message);

  const create = useMutation({ mutationFn: api.createLocation, onSuccess: () => { setName(""); setError(""); refresh(); }, onError });
  const rename = useMutation({ mutationFn: (l: { id: number; name: string }) => api.renameLocation(l.id, l.name), onSuccess: () => { setError(""); refresh(); }, onError });
  const remove = useMutation({ mutationFn: api.deleteLocation, onSuccess: () => { setError(""); refresh(); }, onError });

  const submit = (e: FormEvent) => { e.preventDefault(); create.mutate(name); };

  return (
    <>
      <h2>Locations</h2>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="table-wrap"><table>
        <thead><tr><th>Name</th><th /></tr></thead>
        <tbody>
          {locations.map((l) => (
            <tr key={l.id}>
              <td>{l.name}</td>
              <td className="actions">
                <button onClick={() => { const n = prompt("New name", l.name); if (n && n.trim() && n !== l.name) rename.mutate({ id: l.id, name: n }); }}>Rename</button>
                <button className="danger" onClick={() => confirm(`Delete ${l.name}? Employees who preferred it will have no location preference.`) && remove.mutate(l.id)}>Delete</button>
              </td>
            </tr>
          ))}
          {locations.length === 0 && <tr><td colSpan={2}>No locations yet.</td></tr>}
        </tbody>
      </table></div>
      <form className="inline" style={{ marginTop: 12 }} onSubmit={submit}>
        <input placeholder="New location" value={name} onChange={(e) => setName(e.target.value)} required />
        <button className="primary">Add location</button>
      </form>
    </>
  );
}
