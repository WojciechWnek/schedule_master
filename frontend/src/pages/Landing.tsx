import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../auth";

export default function Landing() {
  const { user } = useAuth();
  if (user) return <Navigate to="/" replace />;
  return (
    <section className="landing">
      <h1>Schedule Master</h1>
      <p>Build weekly shift schedules in minutes. Employees see their own shifts at a glance.</p>
      <div className="actions">
        <Link to="/login" className="btn primary">Sign in</Link>
        <Link to="/signup" className="btn">Sign up</Link>
      </div>
    </section>
  );
}
