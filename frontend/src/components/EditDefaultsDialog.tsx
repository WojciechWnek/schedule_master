import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { FormEvent, useState } from "react";
import { toast } from "sonner";
import { api, Defaults, Location, ShiftType, User } from "../api";
import { DAY_NAMES, DAYS_REQUIRED } from "../pages/Preferences";
import { shiftHours } from "../shiftTypes";
import IconButton from "./IconButton";
import { Button } from "./ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "./ui/dialog";
import Dropdown from "./Dropdown";
import { Chip } from "./ui/chip";
import { Label } from "./ui/label";

interface Props { user: User; defaults: Defaults | undefined; locations: Location[]; shiftTypes: ShiftType[] }

/** "Edit" button opening the manager-only default preferences of one employee. */
export default function EditDefaultsDialog({ user, defaults, locations, shiftTypes }: Props) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [shift, setShift] = useState<number | null>(null);
  const [days, setDays] = useState<number[]>([]);
  const [locationId, setLocationId] = useState<number | null>(null);
  const save = useMutation({
    mutationFn: () => api.setDefaults(user.id, { shift, days: days.length ? days : null, location_id: locationId }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["users"] });
      toast.success(`Saved defaults for ${user.name}.`);
      setOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const onOpenChange = (next: boolean) => {
    if (next) { setShift(defaults?.shift ?? null); setDays(defaults?.days ?? []); setLocationId(defaults?.location_id ?? null); }
    setOpen(next);
  };
  const toggleDay = (d: number) => setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));
  const daysOk = days.length === 0 || days.length === DAYS_REQUIRED;
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(); };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* disabled until the saved defaults have loaded, so saving can't wipe them with an empty form */}
      <DialogTrigger asChild>
        <IconButton tooltip="Edit default preferences" disabled={!defaults} aria-label={`Edit ${user.name}`}><Pencil aria-hidden="true" /></IconButton>
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Default preferences for {user.name}</DialogTitle>
          <DialogDescription>
            Only managers can see these. Auto-schedule uses them when {user.name} hasn't chosen their own.
            {(user.preferred_shift || user.preferred_days) && ` ${user.name} has chosen their own preferences, which come first.`}
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-3.5" onSubmit={submit}>
          <fieldset className="grid gap-1.5">
            <legend className="mb-1.5 text-sm text-muted-foreground">Shift</legend>
            <div className="flex flex-wrap gap-2">
              {[null, ...shiftTypes].map((t) => (
                <Chip key={t?.id ?? "none"} className="px-3 py-1.5 text-sm" type="radio" name="default-shift" checked={shift === (t?.id ?? null)} onChange={() => setShift(t?.id ?? null)}>
                  {t ? `${t.name}, ${shiftHours(t)}` : "Not set"}
                </Chip>
              ))}
            </div>
          </fieldset>
          <fieldset className="grid gap-1.5">
            <legend className="mb-1.5 text-sm text-muted-foreground">Working days (choose {DAYS_REQUIRED}, or none)</legend>
            <div className="flex flex-wrap gap-2">
              {DAY_NAMES.map((name, d) => (
                <Chip key={d} className="px-3 py-1.5 text-sm" type="checkbox" checked={days.includes(d)} onChange={() => toggleDay(d)}>{name}</Chip>
              ))}
            </div>
            <p className={daysOk ? "text-sm text-muted-foreground" : "text-sm font-medium text-destructive"} aria-live="polite">{days.length} of {DAYS_REQUIRED} selected</p>
          </fieldset>
          <Label>Location
            <Dropdown value={String(locationId ?? "")} onChange={(v) => setLocationId(v ? Number(v) : null)}
                      options={[{ value: "", label: "Not set" }, ...locations.map((l) => ({ value: String(l.id), label: l.name }))]} />
          </Label>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
            <Button type="submit" disabled={!daysOk || save.isPending}>{save.isPending ? "Saving…" : "Save"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
