import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, ReactNode, useCallback, useContext, useMemo, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { api, getToken, setToken, subscribeToken, User } from "./api";

interface AuthCtx {
  user: User | null;
  loading: boolean;
  /** Set when a token is stored but the server couldn't confirm who it belongs to (offline, 5xx). Not set on 401. */
  error: Error | null;
  retry: () => void;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}
const Ctx = createContext<AuthCtx>(null!);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  // Whenever the token changes (sign in/out, expired session, another tab), drop everything cached for the
  // previous session before React re-renders, so one user's data is never shown to the next.
  const subscribe = useCallback((onChange: () => void) => subscribeToken(() => {
    qc.clear();
    if (!getToken()) toast.dismiss(); // messages can name people; don't leave them up on the signed-out screen
    onChange();
  }), [qc]);
  const token = useSyncExternalStore(subscribe, getToken);

  const me = useQuery({ queryKey: ["me", token], queryFn: api.me, enabled: !!token, retry: false });

  const login = useCallback(async (email: string, password: string) => {
    const { access_token } = await api.login(email, password);
    setToken(access_token);
    // Resolve once the user is known, so a failure shows up on the sign-in form instead of leaving it hanging.
    await qc.fetchQuery({ queryKey: ["me", access_token], queryFn: api.me });
  }, [qc]);
  const logout = useCallback(() => setToken(null), []);

  const value = useMemo<AuthCtx>(() => ({
    user: token ? me.data ?? null : null,
    loading: !!token && me.isPending && !me.isError,
    error: token && me.isError ? (me.error as Error) : null,
    retry: () => { void me.refetch(); },
    login,
    logout,
  }), [token, me.data, me.isPending, me.isError, me.error, me.refetch, login, logout]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
