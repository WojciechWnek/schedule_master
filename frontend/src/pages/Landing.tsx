import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../auth";

// A static sample week: who works when, drawn the way the real schedule draws it.
const SAMPLE: { name: string; shifts: ({ t: string; at: number; len: number; flag?: boolean } | null)[] }[] = [
  { name: "Ana", shifts: [{ t: "06–14", at: 6, len: 8 }, { t: "06–14", at: 6, len: 8 }, null, { t: "06–14", at: 6, len: 8 }, { t: "06–14", at: 6, len: 8 }] },
  { name: "Marek", shifts: [{ t: "14–22", at: 14, len: 8 }, null, { t: "14–22", at: 14, len: 8 }, { t: "14–22", at: 14, len: 8 }, { t: "14–22", at: 14, len: 8, flag: true }] },
  { name: "Ola", shifts: [null, { t: "14–22", at: 14, len: 8 }, { t: "06–14", at: 6, len: 8 }, { t: "06–14", at: 6, len: 8 }, null] },
  { name: "Piotr", shifts: [{ t: "06–14", at: 6, len: 8 }, { t: "06–14", at: 6, len: 8 }, { t: "06–14", at: 6, len: 8 }, null, { t: "06–14", at: 6, len: 8 }] },
];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

export default function Landing() {
  const { user } = useAuth();
  if (user) return <Navigate to="/" replace />;
  let i = 0;
  return (
    <section className="landing">
      <div>
        <h1>Plan the week. Everyone sees their shifts.</h1>
        <p>Managers build the rota on one grid. Double-booked shifts are blocked, and long days or weeks are flagged. Employees open the app and see only their own hours.</p>
        <div className="actions">
          <Link to="/login" className="btn primary">Sign in</Link>
          <Link to="/signup" className="btn">Create an account</Link>
        </div>
      </div>
      <figure className="sample" aria-label="Sample week schedule">
        <div className="row head"><span /> {DAYS.map((d) => <span key={d}>{d}</span>)}</div>
        {SAMPLE.map((p) => (
          <div className="row" key={p.name}>
            <span>{p.name}</span>
            {p.shifts.map((s, k) => (
              <span key={k}>
                {s && (
                  <div className={"shift" + (s.flag ? " flagged" : "")} style={{ ["--i" as string]: i++ }}>
                    {s.t}
                    <span className="track" aria-hidden="true"><i style={{ left: `${(s.at / 24) * 100}%`, width: `${(s.len / 24) * 100}%` }} /></span>
                  </div>
                )}
              </span>
            ))}
          </div>
        ))}
        <figcaption>An orange shift means that person is over the daily or weekly hour limit.</figcaption>
      </figure>
    </section>
  );
}
