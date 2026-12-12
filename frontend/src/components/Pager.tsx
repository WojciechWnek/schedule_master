import { LIMITS, Limit } from "../employees";
import Dropdown from "./Dropdown";

/** The footer shared by the paged lists (Employees, Schedule): rows per page and the total on the left, Previous / Next on the right.
 *  `summary` is the total as a phrase that can follow "out of", e.g. "14 people". */
export default function Pager({ label, summary, page, pages, limit, onPage, onLimit }: {
  label: string; summary: string; page: number; pages: number; limit: Limit; onPage: (page: number) => void; onLimit: (limit: Limit) => void;
}) {
  return (
    <nav className="pager" aria-label={label}>
      {/* reads as one sentence: "Show [10] out of 14 people" */}
      <div className="note pager-limit">
        <span>Show</span>
        <Dropdown aria-label="Rows per page" value={String(limit)} onChange={(v) => onLimit(LIMITS.find((l) => String(l) === v)!)}
                  options={LIMITS.map((l) => ({ value: String(l), label: l === "all" ? "All" : String(l) }))} />
        <span role="status">out of {summary}</span>
      </div>
      <span className="spacer" />
      {pages > 1 && <>
        <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
        <span className="note">Page {page} of {pages}</span>
        <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
      </>}
    </nav>
  );
}
