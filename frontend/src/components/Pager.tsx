/** The "N people / Previous / Page x of y / Next" footer shared by the paged lists (Employees, Schedule). */
export default function Pager({ label, summary, page, pages, onPage }: { label: string; summary: string; page: number; pages: number; onPage: (page: number) => void }) {
  return (
    <nav className="pager" aria-label={label}>
      <span className="note" role="status">{summary}</span>
      <span className="spacer" />
      {pages > 1 && <>
        <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
        <span className="note">Page {page} of {pages}</span>
        <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
      </>}
    </nav>
  );
}
