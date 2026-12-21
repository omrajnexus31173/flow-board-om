import { Link } from "react-router-dom";
import { Moon, Sun, Monitor } from "lucide-react";
import { useTheme, type ThemePreference } from "../lib/theme";

export function Logo({ to = "/", compact = false }: { to?: string; compact?: boolean }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5 rounded-md" aria-label="Flow Board home">
      <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-white shadow-sm">
        <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
          <path d="M5 7h7" />
          <path d="M5 12h11" />
          <path d="M5 17h5" />
          <path d="M16 7l3 3-3 3" />
        </svg>
      </span>
      {!compact && <span className="font-display text-lg font-semibold tracking-tight text-ink">Flow Board</span>}
    </Link>
  );
}

const OPTIONS: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light theme", icon: Sun },
  { value: "dark", label: "Dark theme", icon: Moon },
  { value: "system", label: "System theme", icon: Monitor },
];

/** Segmented control for light / dark / system theme. */
export function ThemeToggle() {
  const { preference, setPreference } = useTheme();
  return (
    <div role="radiogroup" aria-label="Theme" className="inline-flex items-center rounded-md border border-line bg-surface p-0.5">
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const active = preference === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={label}
            title={label}
            onClick={() => setPreference(value)}
            className={`flex h-8 w-8 items-center justify-center rounded-[5px] transition-colors ${
              active ? "bg-primary text-white" : "text-muted hover:text-ink"
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
