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
      await qc.invalidateQueries({ queryKey: ["defaults"] });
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
          <DialogTitle className="m-0">Default preferences for {user.name}</DialogTitle>
          <DialogDescription className="m-0">
            Only managers can see these. Auto-schedule uses them when {user.name} hasn't chosen their own.
            {(user.preferred_shift || user.preferred_days) && ` ${user.name} has chosen their own preferences, which come first.`}
          </DialogDescription>
        </DialogHeader>
        <form className="defaults-form" onSubmit={submit}>
          <fieldset>
            <legend>Shift</legend>
            <div className="chips">
              {[null, ...shiftTypes].map((t) => (
                <label key={t?.id ?? "none"} className="chip">
                  <input type="radio" name="default-shift" checked={shift === (t?.id ?? null)} onChange={() => setShift(t?.id ?? null)} />
                  {t ? `${t.name}, ${shiftHours(t)}` : "Not set"}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Working days (choose {DAYS_REQUIRED}, or none)</legend>
            <div className="chips">
              {DAY_NAMES.map((name, d) => (
                <label key={d} className="chip"><input type="checkbox" checked={days.includes(d)} onChange={() => toggleDay(d)} /> {name}</label>
              ))}
            </div>
            <p className={daysOk ? "note" : "error"} aria-live="polite">{days.length} of {DAYS_REQUIRED} selected</p>
          </fieldset>
          <label>Location
            <select value={locationId ?? ""} onChange={(e) => setLocationId(e.target.value ? Number(e.target.value) : null)}>
              <option value="">Not set</option>
              {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </label>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
            <Button type="submit" disabled={!daysOk || save.isPending}>{save.isPending ? "Saving…" : "Save"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
