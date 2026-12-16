import { cn } from "cn";
import { ReactNode } from "react";
import RowActions from "./RowActions";
import { Heading, Note } from "./ui/typography";

interface Props {
  title: string;
  action?: ReactNode; // beside the title
  columns: string; // grid-template classes for a row: its cells, then the actions
  header?: ReactNode; // above the rows, e.g. a scale the cells are read against
  rows: { key: number; cells: ReactNode; actions: ReactNode }[];
  empty: ReactNode; // shown when there are no rows; pass false while still loading
  error?: ReactNode;
  footer?: ReactNode;
}

/** A titled list of things a manager maintains: one row each, with its actions at the right edge. */
export default function ResourceList({ title, action, columns, header, rows, empty, error, footer }: Props) {
  return (
    <section aria-label={title} className="min-w-0">
      <div className="mb-3 flex min-h-10 items-center justify-between gap-4">
        <Heading className="my-0">{title}</Heading>
        {action}
      </div>
      {error}
      {header}
      <ul className="border-t">
        {rows.map((r) => (
          <li key={r.key} className={cn("grid items-center gap-x-4 gap-y-2 border-b py-3", columns)}>
            {r.cells}
            <RowActions>{r.actions}</RowActions>
          </li>
        ))}
        {rows.length === 0 && empty && <li className="border-b py-3"><Note>{empty}</Note></li>}
      </ul>
      {footer && <div className="mt-3">{footer}</div>}
    </section>
  );
}
