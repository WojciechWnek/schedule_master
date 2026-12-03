import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, ReactNode, useContext, useEffect, useState } from "react";
import { api, getToken, setToken, setUnauthorizedHandler, User } from "./api";

interface AuthCtx { user: User | null; loading: boolean; login: (e: string, p: string) => Promise<void>; logout: () => void }
const Ctx = createContext<AuthCtx>(null!);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [, rerender] = useState(0); // the token lives outside React state; bump to re-evaluate it
  useEffect(() => {
    setUnauthorizedHandler(() => { qc.clear(); rerender((n) => n + 1); });
    return () => setUnauthorizedHandler(null);
  }, [qc]);
  const { data, isLoading } = useQuery({ queryKey: ["me"], queryFn: api.me, enabled: !!getToken(), retry: false });
  const login = async (email: string, password: string) => {
    const { access_token } = await api.login(email, password);
    setToken(access_token);
    rerender((n) => n + 1);
    await qc.invalidateQueries({ queryKey: ["me"] });
  };
  const logout = () => { setToken(null); qc.clear(); rerender((n) => n + 1); };
  const user = getToken() ? data ?? null : null;
  return <Ctx.Provider value={{ user, loading: !!getToken() && isLoading, login, logout }}>{children}</Ctx.Provider>;
}
