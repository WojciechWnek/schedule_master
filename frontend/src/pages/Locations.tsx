import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { FormEvent, useState } from "react";
import { toast } from "sonner";
import { api } from "../api";
import ConfirmButton from "../components/ConfirmButton";
import RenameButton from "../components/RenameButton";
import { Button } from "../components/ui/button";
import { Table, Td, Th } from "../components/ui/table";
import { Input } from "../components/ui/input";
import { Heading } from "../components/ui/typography";

/** Manager-only list of locations that employees can pick as a preference. */
export default function Locations() {
  const qc = useQueryClient();
  const { data: locations = [] } = useQuery({ queryKey: ["locations"], queryFn: api.locations });
  const [name, setName] = useState("");
  const refresh = () => { qc.invalidateQueries({ queryKey: ["locations"] }); qc.invalidateQueries({ queryKey: ["users"] }); };
  const onError = (e: Error) => toast.error(e.message);

  const create = useMutation({ mutationFn: api.createLocation, onSuccess: (l) => { setName(""); toast.success(`Added ${l.name}.`); refresh(); }, onError });
  const rename = useMutation({ mutationFn: (l: { id: number; name: string }) => api.renameLocation(l.id, l.name), onSuccess: (l) => { toast.success(`Renamed to ${l.name}.`); refresh(); }, onError });
  const remove = useMutation({ mutationFn: (l: { id: number; name: string }) => api.deleteLocation(l.id), onSuccess: (_, l) => { toast.success(`Deleted ${l.name}.`); refresh(); }, onError });

  const submit = (e: FormEvent) => { e.preventDefault(); create.mutate(name); };

  return (
    <>
      <Heading>Locations</Heading>
      <Table>
        <thead><tr><Th>Name</Th><Th /></tr></thead>
        <tbody>
          {locations.map((l) => (
            <tr key={l.id}>
              <Td>{l.name}</Td>
              <Td>
                <div className="flex items-center gap-2">
                  <RenameButton title="Rename location" name={l.name} onRename={(n) => rename.mutate({ id: l.id, name: n })} />
                  <ConfirmButton tooltip="Delete" aria-label={`Delete ${l.name}`} variant="danger" destructive title={`Delete ${l.name}?`} confirmLabel="Delete"
                                 description="Employees who preferred it will have no location preference." onConfirm={() => remove.mutate(l)}><Trash2 aria-hidden="true" /></ConfirmButton>
                </div>
              </Td>
            </tr>
          ))}
          {locations.length === 0 && <tr><Td colSpan={2}>No locations yet.</Td></tr>}
        </tbody>
      </Table>
      <form className="mt-3 flex flex-wrap gap-2" onSubmit={submit}>
        <Input placeholder="New location" value={name} onChange={(e) => setName(e.target.value)} required />
        <Button>Add location</Button>
      </form>
    </>
  );
}
