import { Pill } from "./ui/pill";

/** What the green and yellow mean. */
export default function SourceLegend() {
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
      <Pill tone="preferred" className="text-foreground">Preferred</Pill>
      <Pill tone="assigned" className="text-foreground">Assigned</Pill>
      <span>Outlined is what's selected.</span>
    </p>
  );
}
