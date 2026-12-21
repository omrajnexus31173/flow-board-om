import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { ChevronDown, Menu, X } from "lucide-react";
import { Logo, ThemeToggle } from "./brand";
import { useAuth } from "../lib/auth";

const NAV = [
  { to: "/about", label: "About Us" },
  { to: "/pricing", label: "Pricing" },
  { to: "/faq", label: "FAQ" },
  { to: "/contact", label: "Contact" },
];

const FEATURE_LINKS = [
  { href: "/#kanban", label: "Kanban Boards", desc: "Plan work across Up Next, In Progress and Done." },
  { href: "/#team", label: "Team Collaboration", desc: "Organizations, members and role-based access." },
];

export function PublicLayout() {
  const [open, setOpen] = useState(false);
  const [featuresOpen, setFeaturesOpen] = useState(false);
  const location = useLocation();
  const { status } = useAuth();

  useEffect(() => {
    setOpen(false);
    setFeaturesOpen(false);
  }, [location.pathname]);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b border-line/80 bg-canvas/90 backdrop-blur supports-[backdrop-filter]:bg-canvas/75">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />

          <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
            <div
              className="relative"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFeaturesOpen(false);
              }}
            >
              <button
                type="button"
                className="btn-ghost h-9 px-3"
                aria-expanded={featuresOpen}
                aria-haspopup="true"
                onClick={() => setFeaturesOpen((v) => !v)}
                onKeyDown={(e) => e.key === "Escape" && setFeaturesOpen(false)}
              >
                Features <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </button>
              {featuresOpen && (
                <div className="absolute left-0 top-full w-72 pt-2">
                  <div className="rounded-lg border border-line bg-surface p-2 shadow-pop">
                    {FEATURE_LINKS.map((f) => (
                      <a key={f.href} href={f.href} className="block rounded-md px-3 py-2.5 hover:bg-surface-2">
                        <span className="block text-sm font-semibold text-ink">{f.label}</span>
                        <span className="block text-xs text-muted">{f.desc}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                className={({ isActive }) =>
                  `rounded-md px-3 h-9 inline-flex items-center text-sm font-medium transition-colors ${
                    isActive ? "text-primary" : "text-ink-2 hover:text-ink"
                  }`
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <div className="hidden sm:block">
              <ThemeToggle />
            </div>
            {status === "authenticated" ? (
              <Link to="/app" className="btn-primary btn-sm hidden sm:inline-flex">
                Open workspace
              </Link>
            ) : (
              <div className="hidden items-center gap-2 sm:flex">
                <Link to="/login" className="btn-ghost btn-sm">
                  Log in
                </Link>
                <Link to="/signup" className="btn-primary btn-sm">
                  Get started
                </Link>
              </div>
            )}
            <button
              type="button"
              className="btn-secondary h-9 w-9 p-0 lg:hidden"
              aria-label={open ? "Close menu" : "Open menu"}
              aria-expanded={open}
              aria-controls="mobile-nav"
              onClick={() => setOpen((v) => !v)}
            >
              {open ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
        </div>

        {open && (
          <nav id="mobile-nav" aria-label="Mobile" className="border-t border-line bg-surface px-4 pb-5 pt-3 lg:hidden">
            <div className="flex flex-col gap-1">
              <a href="/#kanban" className="rounded-md px-3 py-2.5 text-sm font-medium text-ink-2 hover:bg-surface-2">Kanban Boards</a>
              <a href="/#team" className="rounded-md px-3 py-2.5 text-sm font-medium text-ink-2 hover:bg-surface-2">Team Collaboration</a>
              {NAV.map((n) => (
                <Link key={n.to} to={n.to} className="rounded-md px-3 py-2.5 text-sm font-medium text-ink-2 hover:bg-surface-2">
                  {n.label}
                </Link>
              ))}
            </div>
            <div className="mt-4 flex flex-col gap-2">
              {status === "authenticated" ? (
                <Link to="/app" className="btn-primary">Open workspace</Link>
              ) : (
                <>
                  <Link to="/login" className="btn-secondary">Log in</Link>
                  <Link to="/signup" className="btn-primary">Get started</Link>
                </>
              )}
            </div>
            <div className="mt-4 flex justify-center">
              <ThemeToggle />
            </div>
          </nav>
        )}
      </header>

      <main id="main" className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
          <div className="max-w-xs">
            <Logo />
            <p className="mt-4 text-sm leading-relaxed text-muted">
              Flow Board helps teams organize work into clear boards, from the first idea to the finished task.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-semibold">Product</h3>
            <ul className="mt-3 space-y-2 text-sm text-muted">
              <li><a className="hover:text-ink" href="/#kanban">Kanban Boards</a></li>
              <li><a className="hover:text-ink" href="/#team">Team Collaboration</a></li>
              <li><Link className="hover:text-ink" to="/pricing">Pricing</Link></li>
              <li><Link className="hover:text-ink" to="/faq">FAQ</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold">Company</h3>
            <ul className="mt-3 space-y-2 text-sm text-muted">
              <li><Link className="hover:text-ink" to="/about">About Us</Link></li>
              <li><Link className="hover:text-ink" to="/contact">Contact</Link></li>
              <li><Link className="hover:text-ink" to="/privacy">Privacy Policy</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-line">
          <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <span>© {new Date().getFullYear()} Flow Board. All rights reserved.</span>
            <span>Built for teams that ship.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
