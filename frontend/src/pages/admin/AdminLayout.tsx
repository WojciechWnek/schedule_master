import { useQuery } from "@tanstack/react-query";
import { cn } from "cn";
import { NavLink, Outlet } from "react-router-dom";
import { adminApi } from "../../admin";
import { card } from "../../components/ui/card";

const item = ({ isActive }: { isActive: boolean }) =>
  cn("flex items-baseline justify-between gap-3 rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-paper hover:text-ink",
     isActive && "bg-paper font-medium text-ink");

/** The admin panel's frame: the models in a column on the left, whatever is opened (a list, a form, the history) on the right. */
export default function AdminLayout() {
  const models = useQuery({ queryKey: ["admin", "models"], queryFn: adminApi.models });
  return (
    <div className="grid grid-cols-[220px_minmax(0,1fr)] items-start gap-5 phone:grid-cols-1">
      <nav aria-label="Admin" className={cn(card, "flex flex-col gap-0.5 p-2")}>
        <NavLink to="/admin" end className={item}>All data</NavLink>
        <span className="mt-2 px-3 py-1 text-xs font-medium text-muted-foreground">Data</span>
        {models.data?.map((m) => (
          <NavLink key={m.name} to={`/admin/${m.name}`} className={item}>
            <span>{m.label_plural}</span><span className="text-xs tabular-nums text-muted-foreground">{m.count}</span>
          </NavLink>
        ))}
        <span className="mt-2 px-3 py-1 text-xs font-medium text-muted-foreground">Log</span>
        <NavLink to="/admin/history" className={item}>History</NavLink>
      </nav>
      <div className="min-w-0"><Outlet /></div>
    </div>
  );
}
