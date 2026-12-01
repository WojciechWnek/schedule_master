import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, ReactNode, useContext } from "react";
import { api, getToken, setToken, User } from "./api";

interface AuthCtx { user: User | null; loading: boolean; login: (e: string, p: string) => Promise<void>; logout: () => void }
const Ctx = createContext<AuthCtx>(null!);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["me"], queryFn: api.me, enabled: !!getToken(), retry: false });
  const login = async (email: string, password: string) => {
    const { access_token } = await api.login(email, password);
    setToken(access_token);
    await qc.invalidateQueries({ queryKey: ["me"] });
  };
  const logout = () => { setToken(null); qc.clear(); };
  const user = getToken() ? data ?? null : null;
  return <Ctx.Provider value={{ user, loading: !!getToken() && isLoading, login, logout }}>{children}</Ctx.Provider>;
}
