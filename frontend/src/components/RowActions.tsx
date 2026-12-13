import { ReactNode } from "react";

/** The buttons at the end of a table row. */
export default function RowActions({ children }: { children: ReactNode }) {
  return <div className="flex items-center gap-2">{children}</div>;
}
