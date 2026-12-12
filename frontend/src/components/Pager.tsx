import { LIMITS, Limit } from "../employees";

/** The footer shared by the paged lists (Employees, Schedule): the count, rows per page, and Previous / Next. */
export default function Pager({ label, summary, page, pages, limit, onPage, onLimit }: {
  label: string; summary: string; page: number; pages: number; limit: Limit; onPage: (page: number) => void; onLimit: (limit: Limit) => void;
}) {
  return (
    <nav className="pager" aria-label={label}>
      <span className="note" role="status">{summary}</span>
      <span className="spacer" />
      <label className="note pager-limit">Show
        <select value={String(limit)} onChange={(e) => onLimit(LIMITS.find((l) => String(l) === e.target.value)!)}>
          {LIMITS.map((l) => <option key={l} value={l}>{l === "all" ? "All" : l}</option>)}
        </select>
      </label>
      {pages > 1 && <>
        <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
        <span className="note">Page {page} of {pages}</span>
        <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
      </>}
    </nav>
  );
}
