import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, setAccessToken, setRefreshHandler, setSessionExpiredHandler, type PublicUser } from "./api";

type Status = "loading" | "authenticated" | "anonymous";

interface AuthContextValue {
  status: Status;
  user: PublicUser | null;
  login: (input: { email: string; password: string }) => Promise<void>;
  register: (input: { username: string; email: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
  /** True after an explicit sign-out; cleared by the next login. Suppresses return-to paths. */
  signedOut: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function hasSessionHint(): boolean {
  return document.cookie.split(";").some((c) => c.trim() === "fb_session=1");
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [user, setUser] = useState<PublicUser | null>(null);
  const [signedOut, setSignedOut] = useState(false);

  const applySession = useCallback((payload: { user: PublicUser; accessToken: string }) => {
    setAccessToken(payload.accessToken);
    setUser(payload.user);
    setSignedOut(false);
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
    // Only ask the server to refresh when the session hint cookie exists. Anonymous visitors
    // (including the public site) then make no 401 request at all.
    if (!hasSessionHint()) {
      setStatus("anonymous");
    } else {
      refresh().then((ok) => {
        if (!cancelled && !ok) setStatus("anonymous");
      });
    }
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
      setSignedOut(true);
    }
  }, [clearSession]);

  const value = useMemo(
    () => ({ status, user, login, register, logout, signedOut }),
    [status, user, login, register, logout, signedOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
