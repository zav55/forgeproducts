import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, hasSession } from "./api";
import { TOKEN_KEY } from "./config";
import { lsSet } from "./storage";
import type { Me } from "./types";

type AuthState = {
  me: Me | null;
  loading: boolean;
  refresh: () => Promise<void>;
  signOut: () => void;
};
const Ctx = createContext<AuthState>({ me: null, loading: true, refresh: async () => {}, signOut: () => {} });
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!hasSession()) { setMe(null); setLoading(false); return; }
    try {
      setMe(await api<Me>("me"));
    } catch {
      setMe(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const signOut = useCallback(() => {
    lsSet(TOKEN_KEY, "");
    setMe(null);
  }, []);

  useEffect(() => {
    refresh();
    const onOut = () => setMe(null);
    window.addEventListener("fp:signed-out", onOut);
    return () => window.removeEventListener("fp:signed-out", onOut);
  }, [refresh]);

  return <Ctx.Provider value={{ me, loading, refresh, signOut }}>{children}</Ctx.Provider>;
}
