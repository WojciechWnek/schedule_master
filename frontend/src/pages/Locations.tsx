import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useState } from "react";
import { toast } from "sonner";
import { api } from "../api";
import DeleteButton from "../components/DeleteButton";
import RenameButton from "../components/RenameButton";
import ResourceList from "../components/ResourceList";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { useLocations } from "../locations";

/** Manager-only list of locations that employees can pick as a preference. */
export default function Locations() {
  const qc = useQueryClient();
  const locationsQ = useLocations();
  const locations = locationsQ.data ?? [];
  const [name, setName] = useState("");
  const refresh = () => { qc.invalidateQueries({ queryKey: ["locations"] }); qc.invalidateQueries({ queryKey: ["users"] }); };
  const onError = (e: Error) => toast.error(e.message);

  const create = useMutation({ mutationFn: api.createLocation, onSuccess: (l) => { setName(""); toast.success(`Added ${l.name}.`); refresh(); }, onError });
  const rename = useMutation({ mutationFn: (l: { id: number; name: string }) => api.renameLocation(l.id, l.name), onSuccess: (l) => { toast.success(`Renamed to ${l.name}.`); refresh(); }, onError });
  const remove = useMutation({ mutationFn: (l: { id: number; name: string }) => api.deleteLocation(l.id), onSuccess: (_, l) => { toast.success(`Deleted ${l.name}.`); refresh(); }, onError });

  const submit = (e: FormEvent) => { e.preventDefault(); create.mutate(name); };

  return (
    <ResourceList title="Locations" columns="grid-cols-[minmax(0,1fr)_5.5rem]" empty={locationsQ.isSuccess && "No locations yet."}
      rows={locations.map((l) => ({
        key: l.id,
        cells: <p className="font-semibold">{l.name}</p>,
        actions: <>
          <RenameButton title="Rename location" name={l.name} onRename={(n) => rename.mutate({ id: l.id, name: n })} />
          <DeleteButton name={l.name} description="It will be taken off everyone's locations." onConfirm={() => remove.mutate(l)} />
        </>,
      }))}
      footer={
        <form className="flex gap-2" onSubmit={submit}>
          <Input className="min-w-0 flex-1" placeholder="New location" aria-label="New location" value={name} onChange={(e) => setName(e.target.value)} required />
          <Button>Add location</Button>
        </form>
      } />
  );
}
