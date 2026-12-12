import { Link } from "react-router-dom";

/** The app mark (a tiny rota: three rows of shift bars) with its name, linking to the home page. */
export default function Logo() {
  return (
    <Link to="/" className="group inline-flex items-center gap-2.5 justify-self-start text-foreground" aria-label="Schedule Master, home">
      <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true" focusable="false">
        <rect x="1" y="1" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" />
        <rect x="5" y="6" width="10" height="3.5" fill="currentColor" />
        <rect x="11" y="12.25" width="12" height="3.5" fill="currentColor" />
        <rect x="5" y="18.5" width="9" height="3.5" fill="currentColor" />
      </svg>
      <span className="text-lg font-bold tracking-tight group-hover:underline">Schedule Master</span>
    </Link>
  );
}
