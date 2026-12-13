import { ReactNode } from "react";
import RowActions from "./RowActions";
import { Table, Td, Th } from "./ui/table";
import { Heading } from "./ui/typography";

interface Props {
  title: string;
  columns: string[];
  rows: { key: number; cells: ReactNode[]; actions: ReactNode }[];
  empty: ReactNode; // shown when there are no rows; pass false while still loading
  error?: ReactNode;
  children: ReactNode; // the "add" control under the table
}

/** A titled list of things a manager maintains: one row each, with its actions. */
export default function ResourceTable({ title, columns, rows, empty, error, children }: Props) {
  return (
    <>
      <Heading>{title}</Heading>
      {error}
      <Table>
        <thead><tr>{columns.map((c) => <Th key={c}>{c}</Th>)}<Th /></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              {r.cells.map((cell, i) => <Td key={i}>{cell}</Td>)}
              <Td><RowActions>{r.actions}</RowActions></Td>
            </tr>
          ))}
          {rows.length === 0 && empty && <tr><Td colSpan={columns.length + 1}>{empty}</Td></tr>}
        </tbody>
      </Table>
      <div className="mt-3">{children}</div>
    </>
  );
}
