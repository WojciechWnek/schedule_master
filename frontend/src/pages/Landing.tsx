import { cn } from "cn";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../auth";
import HoursWarning from "../components/HoursWarning";
import ShiftBlock from "../components/ShiftBlock";
import { Button } from "../components/ui/button";
import { Title } from "../components/ui/typography";

// A static sample week: who works when, drawn the way the real schedule draws it.
const SAMPLE: { name: string; shifts: ({ t: string; at: number; len: number; } | null)[] }[] = [
  { name: "Ana", shifts: [{ t: "06–14", at: 6, len: 8 }, { t: "06–14", at: 6, len: 8 }, null, { t: "06–14", at: 6, len: 8 }, { t: "06–14", at: 6, len: 8 }] },
  { name: "Marek", shifts: Array(5).fill({ t: "14–00", at: 14, len: 10 }) },
  { name: "Ola", shifts: [null, { t: "14–22", at: 14, len: 8 }, { t: "06–14", at: 6, len: 8 }, { t: "06–14", at: 6, len: 8 }, null] },
  { name: "Piotr", shifts: [{ t: "06–14", at: 6, len: 8 }, { t: "06–14", at: 6, len: 8 }, { t: "06–14", at: 6, len: 8 }, null, { t: "06–14", at: 6, len: 8 }] },
];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const WEEKLY_LIMIT = 48; // as the server's default

export default function Landing() {
  const { user } = useAuth();
  if (user) return <Navigate to="/" replace />;
  let i = 0;
  const cell = "border-l p-1.5 first:border-l-0 first:font-bold";
  const row = "grid grid-cols-[64px_repeat(5,1fr)_64px]";
  return (
    <section className="my-14 grid grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] items-center gap-14 phone:mt-6 phone:grid-cols-1 phone:gap-8">
      <div>
        <Title className="text-[clamp(36px,5.2vw,60px)]/[1.1]">Plan the week. Everyone sees their shifts.</Title>
        <p className="mt-[18px] mb-7 text-[19px] text-muted-foreground">Managers build the rota on one grid. Double-booked shifts are blocked, and long days or weeks are flagged. Employees open the app and see only their own hours.</p>
        <div className="flex items-center gap-2">
          <Button asChild size="lg"><Link to="/login">Sign in</Link></Button>
          <Button asChild size="lg" variant="outline"><Link to="/signup">Create an account</Link></Button>
        </div>
      </div>
      <figure className="border border-ink bg-background text-[13px]" aria-label="Sample week schedule">
        <div className={cn(row, "border-b-2 border-ink font-medium")}><span className={cell} />{DAYS.map((d) => <span key={d} className={cell}>{d}</span>)}<span className={cell}>Hours</span></div>
        {SAMPLE.map((p) => {
          const total = p.shifts.reduce((sum, s) => sum + (s?.len ?? 0), 0);
          return (
          <div className={cn(row, "min-h-12 border-b last:border-b-0")} key={p.name}>
            <span className={cell}>{p.name}</span>
            {p.shifts.map((s, k) => (
              <span key={k} className={cell}>
                {s && (
                  <ShiftBlock at={(s.at / 24) * 100} width={(s.len / 24) * 100} className="mb-0" style={{ animationDelay: `${i++ * 70}ms` }}>
                    {s.t}
                  </ShiftBlock>
                )}
              </span>
            ))}
            <span className={cell}>{total}<HoursWarning messages={total > WEEKLY_LIMIT ? [`Weekly hours: ${total}h (limit ${WEEKLY_LIMIT}h)`] : undefined} /></span>
          </div>
          );
        })}
        <figcaption className="border-t border-ink px-2.5 py-2 text-muted-foreground">A red ! beside the hours means that person is over the daily or weekly limit.</figcaption>
      </figure>
    </section>
  );
}
