import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "../api";
import DeleteButton from "../components/DeleteButton";
import NameDialog from "../components/NameDialog";
import RenameButton from "../components/RenameButton";
import ResourceList from "../components/ResourceList";
import { Button } from "../components/ui/button";
import { Truncate } from "../components/ui/truncate";
import { useLocations } from "../locations";

/** Manager-only list of locations that employees can pick as a preference. */
export default function Locations() {
  const qc = useQueryClient();
  const locationsQ = useLocations();
  const locations = locationsQ.data ?? [];
  const refresh = () => { qc.invalidateQueries({ queryKey: ["locations"] }); qc.invalidateQueries({ queryKey: ["users"] }); };
  const onError = (e: Error) => toast.error(e.message);

  const create = useMutation({ mutationFn: api.createLocation, onSuccess: (l) => { toast.success(`Added ${l.name}.`); refresh(); }, onError });
  const rename = useMutation({ mutationFn: (l: { id: number; name: string }) => api.renameLocation(l.id, l.name), onSuccess: (l) => { toast.success(`Renamed to ${l.name}.`); refresh(); }, onError });
  const remove = useMutation({ mutationFn: (l: { id: number; name: string }) => api.deleteLocation(l.id), onSuccess: (_, l) => { toast.success(`Deleted ${l.name}.`); refresh(); }, onError });

  return (
    <ResourceList title="Locations" columns="grid-cols-[minmax(0,1fr)_5.5rem]" empty={locationsQ.isSuccess && "No locations yet."}
      action={<NameDialog title="Add location" trigger={<Button type="button">Add location</Button>} onSave={(name) => create.mutateAsync(name)} />}
      rows={locations.map((l) => ({
        key: l.id,
        cells: <Truncate className="font-semibold">{l.name}</Truncate>,
        actions: <>
          <RenameButton title="Rename location" name={l.name} onRename={(n) => rename.mutate({ id: l.id, name: n })} />
          <DeleteButton name={l.name} description="It will be taken off everyone's locations." onConfirm={() => remove.mutate(l)} />
        </>,
      }))} />
  );
}
