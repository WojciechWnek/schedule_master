import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api, ShiftType, ShiftTypeInput } from "../api";
import ConfirmButton from "../components/ConfirmButton";
import IconButton from "../components/IconButton";
import ShiftTypeDialog from "../components/ShiftTypeDialog";
import { shiftHours, useShiftTypes } from "../shiftTypes";
import { Button } from "../components/ui/button";
import { Table, Td, Th } from "../components/ui/table";
import { ErrorText, Heading } from "../components/ui/typography";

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
    <>
      <Heading>Shifts</Heading>
      {typesQ.isError && <ErrorText role="alert">Couldn't load shifts: {typesQ.error.message}</ErrorText>}
      <Table>
        <thead><tr><Th>Name</Th><Th>Hours</Th><Th /></tr></thead>
        <tbody>
          {types.map((t) => (
            <tr key={t.id}>
              <Td>{t.name}</Td>
              <Td>{shiftHours(t)}</Td>
              <Td>
                <div className="flex items-center gap-2">
                  <ShiftTypeDialog title={`Edit ${t.name}`} shiftType={t} onSave={(input) => update.mutateAsync({ id: t.id, input })}>
                    <IconButton tooltip="Edit" aria-label={`Edit ${t.name}`}><Pencil aria-hidden="true" /></IconButton>
                  </ShiftTypeDialog>
                  <ConfirmButton tooltip="Delete" variant="danger" aria-label={`Delete ${t.name}`} destructive title={`Delete ${t.name}?`} confirmLabel="Delete"
                                 description="Anyone who prefers it will have no shift preference. Shifts already on the calendar stay." onConfirm={() => remove.mutate(t)}>
                    <Trash2 aria-hidden="true" />
                  </ConfirmButton>
                </div>
              </Td>
            </tr>
          ))}
          {typesQ.isSuccess && types.length === 0 && <tr><Td colSpan={3}>No shifts yet. Auto-schedule needs at least one.</Td></tr>}
        </tbody>
      </Table>
      <div className="mt-3">
        <ShiftTypeDialog title="Add shift" onSave={(input) => create.mutateAsync(input)}>
          <Button type="button">Add shift</Button>
        </ShiftTypeDialog>
      </div>
    </>
  );
}
