import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, setAccessToken, setRefreshHandler, setSessionExpiredHandler, type PublicUser } from "./api";

type Status = "loading" | "authenticated" | "anonymous";

interface AuthContextValue {
  status: Status;
  user: PublicUser | null;
  login: (input: { email: string; password: string }) => Promise<void>;
  register: (input: { username: string; email: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [user, setUser] = useState<PublicUser | null>(null);

  const applySession = useCallback((payload: { user: PublicUser; accessToken: string }) => {
    setAccessToken(payload.accessToken);
    setUser(payload.user);
    setStatus("authenticated");
  }, []);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setStatus("anonymous");
  }, []);

  /** Uses the httpOnly refresh cookie to obtain a new access token. */
  const refresh = useCallback(async (): Promise<boolean> => {
    try {
      applySession(await api.refreshSession());
      return true;
    } catch {
      clearSession();
      return false;
    }
  }, [applySession, clearSession]);

  // Restore the session on first load (survives page refresh via the cookie).
  useEffect(() => {
    setRefreshHandler(refresh);
    setSessionExpiredHandler(clearSession);
    let cancelled = false;
    refresh().then((ok) => {
      if (!cancelled && !ok) setStatus("anonymous");
    });
    return () => {
      cancelled = true;
      setRefreshHandler(null);
      setSessionExpiredHandler(null);
    };
  }, [refresh, clearSession]);

  const login = useCallback(async (input: { email: string; password: string }) => {
    applySession(await api.login(input));
  }, [applySession]);

  const register = useCallback(async (input: { username: string; email: string; password: string }) => {
    applySession(await api.register(input));
  }, [applySession]);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const value = useMemo(
    () => ({ status, user, login, register, logout }),
    [status, user, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
