import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate, useParams, Link } from "react-router-dom";
import { Building2, ChevronsUpDown, LayoutDashboard, LogOut, Menu, Plus, Settings, X, Kanban, type LucideIcon } from "lucide-react";
import { Logo, ThemeToggle } from "./brand";
import { Avatar, Spinner } from "./ui";
import { useAuth } from "../lib/auth";
import { useWorkspace, WorkspaceProvider } from "../lib/workspace";
import { api, errorMessage, type Board } from "../lib/api";
import { useTheme } from "../lib/theme";

/** Authenticated layout. Reads :orgId from the URL when present so the org switcher stays in sync. */
export function AppShell() {
  const params = useParams();
  return (
    <WorkspaceProvider routeOrgId={params.orgId}>
      <ShellFrame />
    </WorkspaceProvider>
  );
}

function ShellFrame() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawerOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  return (
    <div className="flex min-h-dvh bg-canvas">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-surface lg:flex">
        <SidebarContent />
      </aside>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-navy/60" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
          <aside role="dialog" aria-modal="true" aria-label="Navigation" className="relative flex h-full w-72 max-w-[85vw] flex-col bg-surface shadow-pop">
            <button type="button" autoFocus onClick={() => setDrawerOpen(false)} className="btn-ghost btn-sm absolute right-3 top-3 h-9 w-9 p-0" aria-label="Close navigation">
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
            <SidebarContent />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-surface/95 px-4 backdrop-blur lg:hidden">
          <button type="button" onClick={() => setDrawerOpen(true)} className="btn-secondary h-9 w-9 p-0" aria-label="Open navigation">
            <Menu className="h-4 w-4" aria-hidden="true" />
          </button>
          <Logo compact />
          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </header>
        <main id="main" className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function SidebarContent() {
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center px-5">
        <Logo to="/app" />
      </div>

      <div className="px-3">
        <OrgSwitcher />
      </div>

      <nav aria-label="Workspace" className="mt-4 flex-1 overflow-y-auto px-3 pb-4">
        <div className="space-y-1">
          <SideLink to="/app" end icon={LayoutDashboard} label="Dashboard" />
          <SideLink to="/app/organizations" icon={Building2} label="Organizations" />
        </div>
        <BoardNav />
      </nav>

      <div className="border-t border-line p-3">
        <ProfileMenu />
      </div>
    </div>
  );
}

function SideLink({ to, icon: Icon, label, end }: { to: string; icon: LucideIcon; label: string; end?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors ${
          isActive ? "bg-primary-soft text-primary" : "text-ink-2 hover:bg-surface-2 hover:text-ink"
        }`
      }
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden={true} />
      <span className="truncate">{label}</span>
    </NavLink>
  );
}

function BoardNav() {
  const { activeOrg, loading, boardsRevision } = useWorkspace();
  const [boards, setBoards] = useState<Board[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const location = useLocation();
  const orgId = activeOrg?.id;

  useEffect(() => {
    if (!orgId) {
      setBoards(null);
      return;
    }
    let cancelled = false;
    setBoards(null);
    setError(null);
    api
      .listBoards(orgId)
      .then((res) => !cancelled && setBoards(res.boards))
      .catch((err) => !cancelled && setError(errorMessage(err, "Could not load boards")));
    return () => {
      cancelled = true;
    };
  }, [orgId, location.pathname, boardsRevision]);

  if (loading) return null;
  if (!activeOrg) return null;

  return (
    <div className="mt-6">
      <div className="mb-2 flex items-center justify-between px-3">
        <span className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">Boards</span>
        <Link to={`/app/organizations/${activeOrg.id}`} className="rounded p-1 text-muted hover:bg-surface-2 hover:text-ink" aria-label="Manage boards">
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
      {error && <p className="px-3 text-xs text-danger">{error}</p>}
      {!error && boards === null && (
        <div className="space-y-2 px-3" aria-label="Loading boards">
          <div className="skeleton h-8" />
          <div className="skeleton h-8" />
        </div>
      )}
      {boards && boards.length === 0 && (
        <p className="px-3 text-xs text-muted">No boards yet. Create one from the organization page.</p>
      )}
      <div className="space-y-1">
        {boards?.map((b) => (
          <NavLink
            key={b.id}
            to={`/app/organizations/${activeOrg.id}/boards/${b.id}`}
            className={({ isActive }) =>
              `flex h-9 items-center gap-2.5 rounded-md px-3 text-sm transition-colors ${
                isActive ? "bg-surface-2 font-semibold text-ink" : "text-ink-2 hover:bg-surface-2"
              }`
            }
          >
            <Kanban className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
            <span className="truncate">{b.name}</span>
          </NavLink>
        ))}
      </div>
    </div>
  );
}

function OrgSwitcher() {
  const { orgs, activeOrg, loading, setActiveOrgId } = useWorkspace();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (loading) {
    return <div className="skeleton h-12" aria-label="Loading organizations" />;
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex w-full items-center gap-3 rounded-md border border-line bg-canvas px-3 py-2.5 text-left hover:border-line-strong"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary-soft text-sm font-semibold text-primary">
          {activeOrg ? activeOrg.orgName.charAt(0).toUpperCase() : "?"}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] uppercase tracking-wide text-muted">Organization</span>
          <span className="block truncate text-sm font-semibold text-ink">{activeOrg ? activeOrg.orgName : "None yet"}</span>
        </span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" className="absolute left-0 right-0 top-full z-40 mt-2 overflow-hidden rounded-lg border border-line bg-surface p-1.5 shadow-pop">
          {orgs.length === 0 && <p className="px-3 py-2 text-sm text-muted">You are not in any organization yet.</p>}
          {orgs.map((o) => (
            <button
              key={o.id}
              role="menuitemradio"
              aria-checked={activeOrg?.id === o.id}
              type="button"
              onClick={() => {
                setActiveOrgId(o.id);
                setOpen(false);
                navigate(`/app/organizations/${o.id}`);
              }}
              className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm hover:bg-surface-2 ${
                activeOrg?.id === o.id ? "font-semibold text-primary" : "text-ink-2"
              }`}
            >
              <span className="truncate">{o.orgName}</span>
            </button>
          ))}
          <div className="my-1 border-t border-line" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              navigate("/app/organizations?new=1");
            }}
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm font-medium text-primary hover:bg-surface-2"
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> New organization
          </button>
        </div>
      )}
    </div>
  );
}

function ProfileMenu() {
  const { user, logout } = useAuth();
  const { preference } = useTheme();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const navigate = useNavigate();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  async function onLogout() {
    setLoggingOut(true);
    try {
      await logout();
      navigate("/login", { replace: true });
    } finally {
      setLoggingOut(false);
    }
  }

  if (!user) return null;
  return (
    <div ref={ref} className="relative">
      {open && (
        <div role="menu" className="absolute bottom-full left-0 right-0 mb-2 rounded-lg border border-line bg-surface p-1.5 shadow-pop">
          <div className="px-3 py-2">
            <p className="text-sm font-semibold">{user.username}</p>
            <p className="text-xs text-muted">Signed in</p>
          </div>
          <div className="my-1 border-t border-line" />
          <div className="flex items-center justify-between px-3 py-2 text-sm text-ink-2">
            <span>Theme ({preference})</span>
            <ThemeToggle />
          </div>
          <Link to="/app/account" role="menuitem" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-ink-2 hover:bg-surface-2">
            <Settings className="h-4 w-4" aria-hidden="true" /> Account
          </Link>
          <button type="button" role="menuitem" onClick={onLogout} disabled={loggingOut} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-danger hover:bg-danger-soft disabled:opacity-60">
            {loggingOut ? <Spinner /> : <LogOut className="h-4 w-4" aria-hidden="true" />} Log out
          </button>
        </div>
      )}
      <button type="button" onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open} className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-surface-2">
        <Avatar name={user.username} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{user.username}</span>
          <span className="block text-xs text-muted">Account</span>
        </span>
      </button>
    </div>
  );
}
