import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, errorMessage, type Organization } from "./api";

const ACTIVE_KEY = "flowboard.activeOrg";

interface WorkspaceValue {
  orgs: Organization[];
  loading: boolean;
  error: string | null;
  activeOrg: Organization | null;
  setActiveOrgId: (id: string) => void;
  reloadOrgs: () => Promise<void>;
  /** Increments whenever a board is created or deleted, so the sidebar list refetches. */
  boardsRevision: number;
  bumpBoards: () => void;
}

const WorkspaceContext = createContext<WorkspaceValue | null>(null);

function readActive(): string | null {
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function WorkspaceProvider({ children, routeOrgId }: { children: ReactNode; routeOrgId?: string }) {
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [storedId, setStoredId] = useState<string | null>(readActive);
  const [boardsRevision, setBoardsRevision] = useState(0);
  const bumpBoards = useCallback(() => setBoardsRevision((n) => n + 1), []);

  const reloadOrgs = useCallback(async () => {
    setError(null);
    try {
      const res = await api.listOrgs();
      setOrgs(res.organizations);
    } catch (err) {
      setError(errorMessage(err, "Could not load your organizations."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reloadOrgs();
  }, [reloadOrgs]);

  const setActiveOrgId = useCallback((id: string) => {
    setStoredId(id);
    try {
      localStorage.setItem(ACTIVE_KEY, id);
    } catch {
      /* ignore */
    }
  }, []);

  const activeOrg = useMemo(() => {
    const preferred = routeOrgId ?? storedId;
    return orgs.find((o) => o.id === preferred) ?? orgs[0] ?? null;
  }, [orgs, routeOrgId, storedId]);

  const value = useMemo(
    () => ({ orgs, loading, error, activeOrg, setActiveOrgId, reloadOrgs, boardsRevision, bumpBoards }),
    [orgs, loading, error, activeOrg, setActiveOrgId, reloadOrgs, boardsRevision, bumpBoards],
  );
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return ctx;
}
