import { ReactNode } from "react";
import { Navigate, NavLink, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth";
import Employees from "./pages/Employees";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import Preferences from "./pages/Preferences";
import Schedule from "./pages/Schedule";
import SignUp from "./pages/SignUp";

function Protected({ children, manager }: { children: ReactNode; manager?: boolean }) {
  const { user, loading } = useAuth();
  if (loading) return <p className="center">Loading…</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (manager && user.role !== "manager") return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  const { user, logout } = useAuth();
  return (
    <>
      {user && (
        <header className="topbar">
          <strong>Schedule Master</strong>
          <nav>
            <NavLink to="/" end>Schedule</NavLink>
            <NavLink to="/preferences">My preferences</NavLink>
            {user.role === "manager" && <NavLink to="/employees">Employees</NavLink>}
          </nav>
          <span className="spacer" />
          <span>{user.name} ({user.role})</span>
          <button onClick={logout}>Log out</button>
        </header>
      )}
      <main>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<SignUp />} />
          <Route path="/" element={user ? <Schedule /> : <Landing />} />
          <Route path="/preferences" element={<Protected><Preferences /></Protected>} />
          <Route path="/employees" element={<Protected manager><Employees /></Protected>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </>
  );
}
