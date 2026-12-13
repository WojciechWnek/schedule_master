import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, ShiftType, ShiftTypeInput } from "../api";
import DeleteButton from "../components/DeleteButton";
import EditButton from "../components/EditButton";
import LoadError from "../components/LoadError";
import ResourceTable from "../components/ResourceTable";
import ShiftTypeDialog from "../components/ShiftTypeDialog";
import { shiftHours, useShiftTypes } from "../shiftTypes";
import { Button } from "../components/ui/button";

/** Manager-only list of the shifts that people can prefer and auto-schedule fills. */
export default function ShiftTypes() {
  const qc = useQueryClient();
  const typesQ = useShiftTypes();
  const types = typesQ.data ?? [];
  // Deleting a shift also clears it from people's preferences, so refresh those too.
  const refresh = () => Promise.all(["shiftTypes", "users", "me"].map((key) => qc.invalidateQueries({ queryKey: [key] })));
  const onError = (e: Error) => toast.error(e.message);

  const create = useMutation({ mutationFn: api.createShiftType, onSuccess: (t) => { toast.success(`Added ${t.name}.`); return refresh(); }, onError });
  const update = useMutation({
    mutationFn: (v: { id: number; input: ShiftTypeInput }) => api.updateShiftType(v.id, v.input),
    onSuccess: (t) => { toast.success(`Saved ${t.name}.`); return refresh(); },
    onError,
  });
  const remove = useMutation({ mutationFn: (t: ShiftType) => api.deleteShiftType(t.id), onSuccess: (_, t) => { toast.success(`Deleted ${t.name}.`); return refresh(); }, onError });

  return (
    <ResourceTable title="Shifts" columns={["Name", "Hours"]} empty={typesQ.isSuccess && "No shifts yet. Auto-schedule needs at least one."}
      error={typesQ.isError && <LoadError message={`Couldn't load shifts: ${typesQ.error.message}`} />}
      rows={types.map((t) => ({
        key: t.id,
        cells: [t.name, shiftHours(t)],
        actions: <>
          <ShiftTypeDialog title={`Edit ${t.name}`} shiftType={t} onSave={(input) => update.mutateAsync({ id: t.id, input })}>
            <EditButton label={`Edit ${t.name}`} />
          </ShiftTypeDialog>
          <DeleteButton name={t.name} description="Anyone who prefers it will have no shift preference. Shifts already on the calendar stay." onConfirm={() => remove.mutate(t)} />
        </>,
      }))}>
      <ShiftTypeDialog title="Add shift" onSave={(input) => create.mutateAsync(input)}>
        <Button type="button">Add shift</Button>
      </ShiftTypeDialog>
    </ResourceTable>
  );
}
