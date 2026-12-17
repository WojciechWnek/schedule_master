import { useMutation, useQueryClient } from "@tanstack/react-query";
import { cn } from "cn";
import { toast } from "sonner";
import { api, ShiftType, ShiftTypeInput } from "../api";
import DeleteButton from "../components/DeleteButton";
import EditButton from "../components/EditButton";
import LoadError from "../components/LoadError";
import DayBar, { DayScale } from "../components/DayBar";
import ResourceList from "../components/ResourceList";
import ShiftTypeDialog from "../components/ShiftTypeDialog";
import { shiftLength } from "../dates";
import { shiftHours, shiftTone, useShiftTypes } from "../shiftTypes";
import { Button } from "../components/ui/button";
import { Truncate } from "../components/ui/truncate";

// name and hours, the day bar, the row buttons; on a phone the bar drops to its own line
const COLUMNS = "grid-cols-[minmax(0,9rem)_minmax(0,1fr)_5.5rem] phone:grid-cols-[minmax(0,1fr)_5.5rem]";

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
    <ResourceList title="Shifts" columns={COLUMNS} empty={typesQ.isSuccess && "No shifts yet. Auto-schedule needs at least one."}
      error={typesQ.isError && <LoadError message={`Couldn't load shifts: ${typesQ.error.message}`} />}
      action={<ShiftTypeDialog title="Add shift" onSave={(input) => create.mutateAsync(input)}><Button type="button">Add shift</Button></ShiftTypeDialog>}
      header={types.length > 0 && <div className={cn("grid gap-x-4 pb-1", COLUMNS)}><span className="phone:hidden" /><DayScale className="phone:col-span-2" /></div>}
      rows={types.map((t, i) => ({
        key: t.id,
        cells: <>
          <div className="min-w-0">
            <Truncate className="font-semibold">{t.name}</Truncate>
            <p className="text-sm text-muted-foreground">{shiftHours(t)}, {shiftLength(t.start_time, t.end_time)}</p>
          </div>
          <DayBar start={t.start_time} end={t.end_time} tone={shiftTone(i)} className="phone:order-last phone:col-span-2" />
        </>,
        actions: <>
          <ShiftTypeDialog title={`Edit ${t.name}`} shiftType={t} onSave={(input) => update.mutateAsync({ id: t.id, input })}>
            <EditButton label={`Edit ${t.name}`} />
          </ShiftTypeDialog>
          <DeleteButton name={t.name} description="Anyone who prefers it will have no shift preference. Shifts already on the calendar stay." onConfirm={() => remove.mutate(t)} />
        </>,
      }))} />
  );
}
