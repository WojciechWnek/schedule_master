import { LIMITS, Limit } from "../employees";
import Dropdown from "./Dropdown";
import { Button } from "./ui/button";

/** The footer shared by the paged lists (Employees, Schedule): rows per page and the total on the left, Previous / Next on the right.
 *  `summary` is the total as a phrase that can follow "out of", e.g. "14 people". */
export default function Pager({ label, summary, page, pages, limit, onPage, onLimit }: {
  label: string; summary: string; page: number; pages: number; limit: Limit; onPage: (page: number) => void; onLimit: (limit: Limit) => void;
}) {
  return (
    <nav className="mt-3 flex flex-wrap items-center gap-2.5" aria-label={label}>
      {/* reads as one sentence: "Show [10] out of 14 people" */}
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <span>Show</span>
        <Dropdown aria-label="Rows per page" value={String(limit)} onChange={(v) => onLimit(LIMITS.find((l) => String(l) === v)!)}
                  options={LIMITS.map((l) => ({ value: String(l), label: l === "all" ? "All" : String(l) }))} />
        <span role="status">out of {summary}</span>
      </div>
      <span className="flex-1" />
      {pages > 1 && <>
        <Button type="button" variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
        <span className="text-sm text-muted-foreground">Page {page} of {pages}</span>
        <Button type="button" variant="outline" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</Button>
      </>}
    </nav>
  );
}
