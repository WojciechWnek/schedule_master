import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { api, AutoScheduleResult, ScheduleMode } from "../api";
import { addDays } from "../dates";
import { Button } from "./ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "./ui/dialog";

const MODES: { value: ScheduleMode; name: string; help: string }[] = [
  { value: "preferences", name: "Follow preferences", help: "Schedules everyone exactly on their preferred shift and days." },
  { value: "coverage", name: "Ensure coverage", help: "Follows preferences, then fills gaps so every shift (1st and 2nd, every day) has at least one person." },
];

const day = (d: Date) => d.toLocaleDateString([], { day: "numeric", month: "short" });

/** "Auto-schedule" button opening a modal with the options; the report of what happened is shown in the same modal. */
export default function AutoScheduleDialog({ weekStart }: { weekStart: Date }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<ScheduleMode>("preferences"); // remembered between openings
  const [result, setResult] = useState<AutoScheduleResult | null>(null);
  const auto = useMutation({
    mutationFn: () => api.autoSchedule(weekStart, mode),
    onSuccess: (r) => { setResult(r); qc.invalidateQueries({ queryKey: ["shifts"] }); },
    onError: (e: Error) => toast.error(`Couldn't auto-schedule: ${e.message}`),
  });
  // Stays open while running, so the report of what was created and skipped can't be lost.
  const onOpenChange = (next: boolean) => {
    if (!next && auto.isPending) return;
    if (next) setResult(null);
    setOpen(next);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild><button type="button" className="primary">Auto-schedule</button></DialogTrigger>
      <DialogContent showCloseButton={false} className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="m-0">Auto-schedule this week</DialogTitle>
          <DialogDescription className="m-0">
            {day(weekStart)} – {day(addDays(weekStart, 6))}. 1st shift 06:00–14:00, 2nd shift 14:00–22:00. Existing shifts are never changed; overlapping ones are skipped.
          </DialogDescription>
        </DialogHeader>
        <fieldset className="mode-set" disabled={auto.isPending}>
          <legend className="sr-only">Mode</legend>
          {MODES.map((m) => (
            <div key={m.value} className="mode">
              <label>
                <input type="radio" name="mode" checked={mode === m.value} onChange={() => { setMode(m.value); setResult(null); }} /> <strong>{m.name}</strong>
              </label>
              <small>{m.help}</small>
            </div>
          ))}
        </fieldset>
        {result && (
          <div role="status">
            <p>Created {result.created.length} shift(s) as drafts. Publish the week when it's ready for employees.</p>
            {result.uncovered.length > 0 && <><strong>Not covered:</strong><ul>{result.uncovered.map((m) => <li key={m}>{m}</li>)}</ul></>}
            {result.skipped.length > 0 && <><strong>Skipped:</strong><ul>{result.skipped.map((m) => <li key={m}>{m}</li>)}</ul></>}
          </div>
        )}
        <DialogFooter>
          <DialogClose asChild><Button type="button" variant="outline" disabled={auto.isPending}>{result ? "Close" : "Cancel"}</Button></DialogClose>
          <Button type="button" disabled={auto.isPending} onClick={() => { setResult(null); auto.mutate(); }}>{auto.isPending ? "Scheduling…" : "Run"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
