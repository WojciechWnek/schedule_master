import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { api, isManager, TimeOff as TimeOffRow } from "../api";
import { useAuth } from "../auth";
import DeleteButton from "../components/DeleteButton";
import Dropdown from "../components/Dropdown";
import { TextField } from "../components/Field";
import FormDialog from "../components/FormDialog";
import LoadError from "../components/LoadError";
import Page from "../components/Page";
import ResourceList from "../components/ResourceList";
import { toDateParam } from "../dates";
import { invalidateSchedule } from "../refresh";
import { Button } from "../components/ui/button";
import { Label } from "../components/ui/label";
import { Truncate } from "../components/ui/truncate";
import { Note } from "../components/ui/typography";

const day = (iso: string) => new Date(`${iso}T00:00`).toLocaleDateString([], { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const range = (t: TimeOffRow) => (t.start_date === t.end_date ? day(t.start_date) : `${day(t.start_date)} – ${day(t.end_date)}`);

/** Days off: your own, or (for a manager) everyone's. Auto-schedule leaves these days empty and a shift on one gets a warning. */
export default function TimeOff() {
  const { user } = useAuth();
  const manages = isManager(user);
  const qc = useQueryClient();
  const today = toDateParam(new Date());
  const [upcomingOnly, setUpcomingOnly] = useState(true);
  const list = useQuery({ queryKey: ["time-off", "list", upcomingOnly ? today : "all"], queryFn: () => api.timeOff(upcomingOnly ? { from: today } : {}) });
  const people = useQuery({ queryKey: ["users"], queryFn: api.users, enabled: manages });
  const names = new Map((people.data ?? []).map((u) => [u.id, u.name]));

  const [who, setWho] = useState<number>(user!.id);
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [note, setNote] = useState("");
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ["time-off"] }), invalidateSchedule(qc)]);

  const add = useMutation({
    mutationFn: () => api.addTimeOff({ user_id: manages ? who : undefined, start_date: from, end_date: to, note }),
    onSuccess: (t) => {
      void refresh();
      if (t.warnings.length) toast.warning("Time off added.", { description: t.warnings.join(" ") });
      else toast.success("Time off added.");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteTimeOff(id),
    onSuccess: () => { void refresh(); toast.success("Time off removed."); },
    onError: (e: Error) => toast.error(e.message),
  });

  const columns = manages ? "grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[180px_minmax(0,1fr)_minmax(0,1fr)_auto]" : "grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]";
  return (
    <Page title="Time off">
      <ResourceList
        title={manages ? "Everyone's time off" : "My time off"}
        action={
          <div className="flex items-center gap-2">
            <Button variant="outline" aria-pressed={!upcomingOnly} onClick={() => setUpcomingOnly(!upcomingOnly)}>{upcomingOnly ? "Show past" : "Hide past"}</Button>
            <FormDialog trigger={<Button>Add time off</Button>} title="Add time off" description="Whole days, both ends included. You won't be scheduled on them automatically."
                        onOpen={() => { setWho(user!.id); setFrom(today); setTo(today); setNote(""); }}
                        onSubmit={() => add.mutateAsync()} submitLabel="Add" busyLabel="Adding…">
              {manages && (
                <Label>Employee
                  <Dropdown value={String(who)} onChange={(v) => setWho(+v)}
                            options={(people.data ?? []).filter((u) => u.is_active).map((u) => ({ value: String(u.id), label: u.name }))} />
                </Label>
              )}
              <div className="grid grid-cols-2 gap-3.5">
                <TextField label="First day" type="date" className="w-full min-w-0" value={from} required
                           onValueChange={(v) => { setFrom(v); if (to < v) setTo(v); }} />
                <TextField label="Last day" type="date" className="w-full min-w-0" value={to} min={from} required onValueChange={setTo} />
              </div>
              <TextField label="Note (optional)" value={note} maxLength={120} onValueChange={setNote} />
            </FormDialog>
          </div>
        }
        columns={columns}
        error={list.isError && <LoadError message={`Couldn't load time off: ${list.error.message}`} onRetry={() => { void list.refetch(); }} />}
        rows={(list.data ?? []).map((t) => ({
          key: t.id,
          cells: (
            <>
              {manages && <span className="min-w-0 font-medium"><Truncate>{names.get(t.user_id) ?? `#${t.user_id}`}</Truncate></span>}
              <span>{range(t)}</span>
              <span className="min-w-0 text-muted-foreground"><Truncate>{t.note || "—"}</Truncate></span>
            </>
          ),
          actions: (
            <DeleteButton name="time off" disabled={remove.isPending}
                          description={`${manages ? `${names.get(t.user_id) ?? "This person"}: ` : ""}${range(t)}. The days are free to schedule again.`}
                          onConfirm={() => remove.mutate(t.id)} />
          ),
        }))}
        empty={list.isSuccess && (upcomingOnly ? "No upcoming time off." : "No time off yet.")}
      />
      {manages && <Note className="mt-4">Booking time off over existing shifts keeps them; they get a warning on the schedule.</Note>}
    </Page>
  );
}
