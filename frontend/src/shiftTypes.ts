import { useQuery } from "@tanstack/react-query";
import { api, ShiftType } from "./api";

/** The manager-configured shifts, ordered by start time. */
export const useShiftTypes = () => useQuery({ queryKey: ["shiftTypes"], queryFn: api.shiftTypes });

export const shiftHours = (t: ShiftType) => `${t.start_time}–${t.end_time}${t.end_time <= t.start_time ? " (next day)" : ""}`;
