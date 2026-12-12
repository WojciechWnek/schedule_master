import type { QueryClient } from "@tanstack/react-query";

/** After any change to shifts: reload them, and the users too, because the schedule's rows are ordered by who works first. */
export const invalidateSchedule = (qc: QueryClient) =>
  Promise.all([qc.invalidateQueries({ queryKey: ["shifts"] }), qc.invalidateQueries({ queryKey: ["users"] })]);
