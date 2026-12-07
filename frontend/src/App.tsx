import { ReactNode } from "react";
import { Navigate, NavLink, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth";
import Account from "./pages/Account";
import Employees from "./pages/Employees";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import Preferences from "./pages/Preferences";
import Schedule from "./pages/Schedule";
import Settings from "./pages/Settings";
import SignUp from "./pages/SignUp";

function Protected({ children, manager }: { children: ReactNode; manager?: boolean }) {
  const { user, loading } = useAuth();
  if (loading) return <p className="center">Loading…</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (manager && user.role !== "manager") return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  const { user, loading, error, retry, logout } = useAuth();
  if (error) {
    // A session is stored but the server couldn't say who it belongs to (offline or a server error). Falling
    // through to the landing page would look like being signed out, so say what happened instead.
    return (
      <main>
        <div className="card load-error" role="alert">
          <h1>Can't reach the server</h1>
          <p className="error">{error.message}</p>
          <div className="actions"><button className="primary" onClick={retry}>Try again</button><button onClick={logout}>Sign out</button></div>
        </div>
      </main>
    );
  }
  return (
    <>
      {user && (
        <header className="topbar">
          <strong className="brand">Schedule Master</strong>
          <nav aria-label="Main">
            <NavLink to="/" end>Schedule</NavLink>
            <NavLink to="/preferences">My preferences</NavLink>
            <NavLink to="/account">Account</NavLink>
            {user.role === "manager" && <NavLink to="/employees">Employees</NavLink>}
            {user.role === "manager" && <NavLink to="/settings">Settings</NavLink>}
          </nav>
          <span className="spacer" />
          <span className="who">{user.name}, {user.role}</span>
          <button onClick={logout}>Sign out</button>
        </header>
      )}
      <main>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<SignUp />} />
          <Route path="/" element={loading ? <p className="center">Loading…</p> : user ? <Schedule /> : <Landing />} />
          <Route path="/preferences" element={<Protected><Preferences /></Protected>} />
          <Route path="/account" element={<Protected><Account /></Protected>} />
          <Route path="/employees" element={<Protected manager><Employees /></Protected>} />
          <Route path="/settings" element={<Protected manager><Settings /></Protected>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </>
  );
}
