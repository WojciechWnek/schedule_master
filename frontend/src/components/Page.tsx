import { ReactNode } from "react";
import { Card } from "./ui/card";
import { Title } from "./ui/typography";

/** A signed-in page on one panel: title, optional actions beside it, content. */
export default function Page({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <Card>
      {actions
        ? <div className="mb-5 flex flex-wrap items-baseline justify-between gap-4"><Title>{title}</Title>{actions}</div>
        : <Title>{title}</Title>}
      {children}
    </Card>
  );
}
