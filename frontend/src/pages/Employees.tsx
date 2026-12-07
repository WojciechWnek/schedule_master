import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2, UserCheck, UserX } from "lucide-react";
import { FormEvent, useState } from "react";
import { toast } from "sonner";
import { api, Role } from "../api";
import { useAuth } from "../auth";
import ConfirmButton from "../components/ConfirmButton";
import EditDefaultsDialog from "../components/EditDefaultsDialog";
import IconButton from "../components/IconButton";
import { DAY_NAMES } from "./Preferences";
import { shiftHours, useShiftTypes } from "../shiftTypes";

export default function Employees() {
  const qc = useQueryClient();
  const { user: me } = useAuth();
  const usersQ = useQuery({ queryKey: ["users"], queryFn: api.users });
  const { data: locations = [] } = useQuery({ queryKey: ["locations"], queryFn: api.locations });
  const users = usersQ.data ?? [];
  const shiftTypes = useShiftTypes().data ?? [];
  const defaultsQ = useQuery({ queryKey: ["defaults"], queryFn: api.defaults });
  const defaultsFor = new Map((defaultsQ.data ?? []).map((d) => [d.user_id, d]));
  const locationName = (id: number | null) => locations.find((l) => l.id === id)?.name ?? "—";
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "employee" as Role });
  const refresh = () => qc.invalidateQueries({ queryKey: ["users"] });
  const onError = (e: Error) => toast.error(e.message);

  const create = useMutation({
    mutationFn: api.createUser,
    onSuccess: (u) => { setForm({ name: "", email: "", password: "", role: "employee" }); toast.success(`Added ${u.name}.`); refresh(); },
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

  const submit = (e: FormEvent) => { e.preventDefault(); create.mutate(form); };

  return (
    <div className="card">
      <h1>Employees</h1>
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
          {users.map((u) => {
            // What auto-schedule would use: their own choice, otherwise the manager's default (marked as such).
            const d = defaultsFor.get(u.id);
            const shiftId = u.preferred_shift ?? d?.shift ?? null;
            const shiftIndex = shiftTypes.findIndex((t) => t.id === shiftId);
            const shift = shiftTypes[shiftIndex];
            const days = u.preferred_days ?? d?.days ?? null;
            const location = u.preferred_location_id ?? d?.location_id ?? null;
            const isDefault = <small className="note default-tag">(default)</small>;
            return (
            <tr key={u.id}>
              <th scope="row">{u.name}</th><td>{u.email}</td><td>{u.role}</td>
              <td>{shift ? <><span className={`pill shift-${(shiftIndex % 3) + 1}`} title={shiftHours(shift)}>{shift.name}</span>{!u.preferred_shift && isDefault}</> : "—"}</td>
              <td>{days ? <><div className="pills">{days.map((day) => <span key={day} className="pill">{DAY_NAMES[day]}</span>)}</div>{!u.preferred_days && isDefault}</> : "—"}</td>
              <td>{locationName(location)}{location !== null && !u.preferred_location_id && isDefault}</td>
              <td>{u.is_active ? "Active" : "Inactive"}</td>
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
      <h2>Add person</h2>
      <form className="form-row" onSubmit={submit}>
        <input aria-label="Name" placeholder="Name" autoComplete="off" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        <input aria-label="Email" type="email" placeholder="Email" autoComplete="off" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
        <input aria-label="Password, at least 8 characters" type="password" placeholder="Password (min 8)" autoComplete="new-password" minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
        <select aria-label="Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
          <option value="employee">Employee</option><option value="manager">Manager</option>
        </select>
        <button className="primary" disabled={create.isPending}>{create.isPending ? "Adding…" : "Add person"}</button>
      </form>
    </div>
  );
}
