import { useQuery } from "@tanstack/react-query";
import { api, ShiftType } from "./api";
import { PillTone } from "./components/ui/pill";

// The shift colours follow the order of the shift types.
const SHIFT_TONES: PillTone[] = ["light", "dark", "orange"];
export const shiftTone = (index: number) => SHIFT_TONES[index % SHIFT_TONES.length];

/** The manager-configured shifts, ordered by start time. */
export const useShiftTypes = () => useQuery({ queryKey: ["shiftTypes"], queryFn: api.shiftTypes });

export const shiftHours = (t: ShiftType) => `${t.start_time}–${t.end_time}${t.end_time <= t.start_time ? " (next day)" : ""}`;
