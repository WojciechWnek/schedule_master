import { cn } from "cn";
import { ReactNode } from "react";
import { Navigate, NavLink, Route, Routes } from "react-router-dom";
import { isManager } from "./api";
import { useAuth } from "./auth";
import Account from "./pages/Account";
import AdminForm from "./pages/admin/AdminForm";
import AdminLayout from "./pages/admin/AdminLayout";
import AdminHistory from "./pages/admin/AdminHistory";
import AdminHome from "./pages/admin/AdminHome";
import AdminList from "./pages/admin/AdminList";
import Employees from "./pages/Employees";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import Preferences from "./pages/Preferences";
import Schedule from "./pages/Schedule";
import TimeOff from "./pages/TimeOff";
import Settings from "./pages/Settings";
import SignUp from "./pages/SignUp";
import { Button } from "./components/ui/button";
import LoadError from "./components/LoadError";
import { Truncate } from "./components/ui/truncate";
import { card } from "./components/ui/card";
import { Loading } from "./components/ui/typography";

const MAIN = "mx-auto max-w-[1240px] px-5 pt-7 pb-16 phone:px-3 phone:pt-4 phone:pb-12";
const navClass = ({ isActive }: { isActive: boolean }) =>
  cn("-mb-0.5 border-b-2 border-transparent px-2.5 py-1.5 text-muted-foreground hover:text-ink", isActive && "border-ink font-medium text-ink");

function Protected({ children, manager, admin }: { children: ReactNode; manager?: boolean; admin?: boolean }) {
  const { user, loading } = useAuth();
  if (loading) return <Loading className="text-center text-base" />;
  if (!user) return <Navigate to="/login" replace />;
  if (manager && !isManager(user)) return <Navigate to="/" replace />;
  if (admin && user.role !== "admin") return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  const { user, loading, error, retry, logout } = useAuth();
  if (error) {
    // A session is stored but the server couldn't say who it belongs to (offline or a server error). Falling
    // through to the landing page would look like being signed out, so say what happened instead.
    return (
      <main className={MAIN}>
        <LoadError className={card} title="Can't reach the server" message={error.message} onRetry={retry}
                   actions={<Button variant="outline" onClick={logout}>Sign out</Button>} />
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
            <NavLink to="/time-off" className={navClass}>Time off</NavLink>
            <NavLink to="/account" className={navClass}>Account</NavLink>
            {isManager(user) && <NavLink to="/employees" className={navClass}>Employees</NavLink>}
            {isManager(user) && <NavLink to="/settings" className={navClass}>Settings</NavLink>}
            {user.role === "admin" && <NavLink to="/admin" className={navClass}>Admin</NavLink>}
          </nav>
          <span className="flex-1" />
          <span className="flex min-w-0 text-sm text-muted-foreground"><Truncate className="max-w-[220px]">{user.name}</Truncate>, {user.role}</span>
          <Button variant="outline" onClick={logout}>Sign out</Button>
        </header>
      )}
      <main className={MAIN}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<SignUp />} />
          <Route path="/" element={loading ? <Loading className="text-center text-base" /> : user ? <Schedule /> : <Landing />} />
          <Route path="/preferences" element={<Protected><Preferences /></Protected>} />
          <Route path="/time-off" element={<Protected><TimeOff /></Protected>} />
          <Route path="/account" element={<Protected><Account /></Protected>} />
          <Route path="/employees" element={<Protected manager><Employees /></Protected>} />
          <Route path="/settings" element={<Protected manager><Settings /></Protected>} />
          <Route path="/admin" element={<Protected admin><AdminLayout /></Protected>}>
            <Route index element={<AdminHome />} />
            <Route path="history" element={<AdminHistory />} />
            <Route path=":model" element={<AdminList />} />
            <Route path=":model/add" element={<AdminForm />} />
            <Route path=":model/:id" element={<AdminForm />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </>
  );
}
