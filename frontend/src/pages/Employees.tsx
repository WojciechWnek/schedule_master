import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useState } from "react";
import { api, Role } from "../api";
import { useAuth } from "../auth";
import { DAY_NAMES } from "./Preferences";
import Locations from "./Locations";

export default function Employees() {
  const qc = useQueryClient();
  const { user: me } = useAuth();
  const usersQ = useQuery({ queryKey: ["users"], queryFn: api.users });
  const { data: locations = [] } = useQuery({ queryKey: ["locations"], queryFn: api.locations });
  const users = usersQ.data ?? [];
  const locationName = (id: number | null) => locations.find((l) => l.id === id)?.name ?? "—";
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "employee" as Role });
  const [error, setError] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: ["users"] });

  const create = useMutation({
    mutationFn: api.createUser,
    onSuccess: () => { setForm({ name: "", email: "", password: "", role: "employee" }); setError(""); refresh(); },
    onError: (e: Error) => setError(e.message),
  });
  const toggle = useMutation({ mutationFn: (u: { id: number; active: boolean }) => api.updateUser(u.id, { is_active: u.active }), onSuccess: refresh, onError: (e: Error) => setError(e.message) });
  const remove = useMutation({ mutationFn: api.deleteUser, onSuccess: refresh, onError: (e: Error) => setError(e.message) });
  // Row actions are disabled while any of them is in flight, so a double click can't fire twice.
  const rowBusy = toggle.isPending || remove.isPending;

  const submit = (e: FormEvent) => { e.preventDefault(); setError(""); create.mutate(form); };

  return (
    <div className="card">
      <h1>Employees</h1>
      {error && <p className="error" role="alert">{error}</p>}
      {usersQ.isError && (
        <div role="alert">
          <p className="error">Couldn't load employees: {usersQ.error.message}</p>
          <button onClick={() => { void usersQ.refetch(); }}>Try again</button>
        </div>
      )}
      {usersQ.isPending && <p className="note" role="status">Loading…</p>}
      <div className="table-wrap"><table>
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Preferred shift</th><th>Preferred days</th><th>Preferred location</th><th>Status</th><th /></tr></thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <th scope="row">{u.name}</th><td>{u.email}</td><td>{u.role}</td>
              <td>{u.preferred_shift ? `${u.preferred_shift === 1 ? "1st" : "2nd"} shift` : "—"}</td>
              <td>{u.preferred_days ? u.preferred_days.map((d) => DAY_NAMES[d]).join(", ") : "—"}</td>
              <td>{locationName(u.preferred_location_id)}</td>
              <td>{u.is_active ? "Active" : "Inactive"}</td>
              <td className="actions">
                {u.id !== me?.id && <>
                  <button disabled={rowBusy} aria-label={`${u.is_active ? "Deactivate" : "Activate"} ${u.name}`} onClick={() => toggle.mutate({ id: u.id, active: !u.is_active })}>{u.is_active ? "Deactivate" : "Activate"}</button>
                  <button className="danger" disabled={rowBusy} aria-label={`Delete ${u.name}`} onClick={() => confirm(`Delete ${u.name} and all their shifts?`) && remove.mutate(u.id)}>Delete</button>
                </>}
              </td>
            </tr>
          ))}
        </tbody>
      </table></div>
      <h2>Add person</h2>
      <form className="inline" onSubmit={submit}>
        <input aria-label="Name" placeholder="Name" autoComplete="off" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        <input aria-label="Email" type="email" placeholder="Email" autoComplete="off" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
        <input aria-label="Password, at least 8 characters" type="password" placeholder="Password (min 8)" autoComplete="new-password" minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
        <select aria-label="Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
          <option value="employee">Employee</option><option value="manager">Manager</option>
        </select>
        <button className="primary" disabled={create.isPending}>{create.isPending ? "Adding…" : "Add person"}</button>
      </form>
      <Locations />
    </div>
  );
}
