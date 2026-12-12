import { cn } from "cn";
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
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";
import { ErrorText, Title } from "./components/ui/typography";

const MAIN = "mx-auto max-w-[1240px] px-5 pt-7 pb-16 phone:px-3 phone:pt-4 phone:pb-12";
const navClass = ({ isActive }: { isActive: boolean }) =>
  cn("-mb-0.5 border-b-2 border-transparent px-2.5 py-1.5 text-muted-foreground hover:text-ink", isActive && "border-ink font-medium text-ink");

function Protected({ children, manager }: { children: ReactNode; manager?: boolean }) {
  const { user, loading } = useAuth();
  if (loading) return <p className="mx-auto text-center text-muted-foreground">Loading…</p>;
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
      <main className={MAIN}>
        <Card className="grid gap-2.5" role="alert">
          <Title>Can't reach the server</Title>
          <ErrorText>{error.message}</ErrorText>
          <div className="flex gap-2"><Button onClick={retry}>Try again</Button><Button variant="outline" onClick={logout}>Sign out</Button></div>
        </Card>
      </main>
    );
  }
  return (
    <>
      {user && (
        <header className="flex flex-wrap items-center gap-5 border-b-2 border-ink px-5 py-3">
          <strong className="text-lg font-bold tracking-tight">Schedule Master</strong>
          <nav aria-label="Main" className="flex flex-wrap gap-1">
            <NavLink to="/" end className={navClass}>Schedule</NavLink>
            <NavLink to="/preferences" className={navClass}>My preferences</NavLink>
            <NavLink to="/account" className={navClass}>Account</NavLink>
            {user.role === "manager" && <NavLink to="/employees" className={navClass}>Employees</NavLink>}
            {user.role === "manager" && <NavLink to="/settings" className={navClass}>Settings</NavLink>}
          </nav>
          <span className="flex-1" />
          <span className="text-sm text-muted-foreground">{user.name}, {user.role}</span>
          <Button variant="outline" onClick={logout}>Sign out</Button>
        </header>
      )}
      <main className={MAIN}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<SignUp />} />
          <Route path="/" element={loading ? <p className="mx-auto text-center text-muted-foreground">Loading…</p> : user ? <Schedule /> : <Landing />} />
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
