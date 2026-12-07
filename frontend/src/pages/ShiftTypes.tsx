import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api, ShiftType, ShiftTypeInput } from "../api";
import ConfirmButton from "../components/ConfirmButton";
import IconButton from "../components/IconButton";
import ShiftTypeDialog from "../components/ShiftTypeDialog";
import { shiftHours, useShiftTypes } from "../shiftTypes";

/** Manager-only list of the shifts that people can prefer and auto-schedule fills. */
export default function ShiftTypes() {
  const qc = useQueryClient();
  const typesQ = useShiftTypes();
  const types = typesQ.data ?? [];
  // Deleting a shift also clears it from people's preferences, so refresh those too.
  const refresh = () => Promise.all(["shiftTypes", "users", "defaults", "me"].map((key) => qc.invalidateQueries({ queryKey: [key] })));
  const onError = (e: Error) => toast.error(e.message);

  const create = useMutation({ mutationFn: api.createShiftType, onSuccess: (t) => { toast.success(`Added ${t.name}.`); return refresh(); }, onError });
  const update = useMutation({
    mutationFn: (v: { id: number; input: ShiftTypeInput }) => api.updateShiftType(v.id, v.input),
    onSuccess: (t) => { toast.success(`Saved ${t.name}.`); return refresh(); },
    onError,
  });
  const remove = useMutation({ mutationFn: (t: ShiftType) => api.deleteShiftType(t.id), onSuccess: (_, t) => { toast.success(`Deleted ${t.name}.`); return refresh(); }, onError });

  return (
    <>
      <h2>Shifts</h2>
      {typesQ.isError && <p className="error" role="alert">Couldn't load shifts: {typesQ.error.message}</p>}
      <div className="table-wrap"><table>
        <thead><tr><th>Name</th><th>Hours</th><th /></tr></thead>
        <tbody>
          {types.map((t) => (
            <tr key={t.id}>
              <td>{t.name}</td>
              <td>{shiftHours(t)}</td>
              <td>
                <div className="actions">
                  <ShiftTypeDialog title={`Edit ${t.name}`} shiftType={t} onSave={(input) => update.mutateAsync({ id: t.id, input })}>
                    <IconButton tooltip="Edit" aria-label={`Edit ${t.name}`}><Pencil aria-hidden="true" /></IconButton>
                  </ShiftTypeDialog>
                  <ConfirmButton tooltip="Delete" className="danger" aria-label={`Delete ${t.name}`} destructive title={`Delete ${t.name}?`} confirmLabel="Delete"
                                 description="Anyone who prefers it will have no shift preference. Shifts already on the calendar stay." onConfirm={() => remove.mutate(t)}>
                    <Trash2 aria-hidden="true" />
                  </ConfirmButton>
                </div>
              </td>
            </tr>
          ))}
          {typesQ.isSuccess && types.length === 0 && <tr><td colSpan={3}>No shifts yet. Auto-schedule needs at least one.</td></tr>}
        </tbody>
      </table></div>
      <div style={{ marginTop: 12 }}>
        <ShiftTypeDialog title="Add shift" onSave={(input) => create.mutateAsync(input)}>
          <button type="button" className="primary">Add shift</button>
        </ShiftTypeDialog>
      </div>
    </>
  );
}
