import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Check, Eye, EyeOff, Circle } from "lucide-react";
import { useAuth } from "../../lib/auth";
import { errorMessage } from "../../lib/api";
import { useDocumentTitle } from "../../lib/use-document-title";
import { Alert, Field, Spinner } from "../../components/ui";
import { Logo } from "../../components/brand";
import { EMAIL_RE, PASSWORD_RULES, USERNAME_RE } from "./validation";

function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <div className="flex items-center justify-between px-4 py-5 sm:px-8">
        <Logo />
      </div>
      <main className="flex flex-1 items-center justify-center px-4 pb-16 pt-4 sm:px-6">
        <div className="w-full max-w-md">
          <div className="card-surface p-6 sm:p-8">
            <h1 className="text-2xl sm:text-3xl">{title}</h1>
            <p className="mt-2 text-sm text-muted">{subtitle}</p>
            <div className="mt-7">{children}</div>
          </div>
          <div className="mt-6 text-center text-sm text-muted">{footer}</div>
        </div>
      </main>
    </div>
  );
}

function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  invalid,
  describedBy,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  invalid?: boolean;
  describedBy?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        type={visible ? "text" : "password"}
        className="input pr-12"
        value={value}
        autoComplete={autoComplete}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        onChange={(e) => onChange(e.target.value)}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-ink"
      >
        {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
      </button>
    </div>
  );
}

function getRedirect(state: unknown): string {
  const from = (state as { from?: string } | null)?.from;
  return typeof from === "string" && from.startsWith("/app") ? from : "/app";
}

export function Login() {
  useDocumentTitle("Log in — Flow Board");
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ identifier?: string; password?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setServerError(null);
    const next: typeof errors = {};
    const id = identifier.trim();
    if (!id) next.identifier = "Enter your email address or username.";
    else if (id.includes("@") && !EMAIL_RE.test(id)) next.identifier = "Enter a valid email address.";
    if (!password) next.password = "Enter your password.";
    setErrors(next);
    if (Object.keys(next).length) return;

    setSubmitting(true);
    try {
      await login({ email: id, password });
      navigate(getRedirect(location.state), { replace: true });
    } catch (err) {
      setServerError(errorMessage(err, "We could not sign you in. Please try again."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in with your email or username."
      footer={
        <>
          New to Flow Board?{" "}
          <Link to="/signup" className="font-semibold text-primary hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-5" aria-label="Log in">
        {serverError && <Alert>{serverError}</Alert>}
        <Field label="Email or username" htmlFor="login-identifier" error={errors.identifier}>
          <input
            id="login-identifier"
            className="input"
            autoComplete="username"
            autoFocus
            value={identifier}
            aria-invalid={!!errors.identifier}
            aria-describedby={errors.identifier ? "login-identifier-error" : undefined}
            onChange={(e) => setIdentifier(e.target.value)}
          />
        </Field>
        <Field label="Password" htmlFor="login-password" error={errors.password}>
          <PasswordInput
            id="login-password"
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
            invalid={!!errors.password}
            describedBy={errors.password ? "login-password-error" : undefined}
          />
        </Field>
        <button type="submit" className="btn-primary btn-lg w-full" disabled={submitting}>
          {submitting && <Spinner />} {submitting ? "Logging in…" : "Log in"}
        </button>
      </form>
    </AuthShell>
  );
}

export function Signup() {
  useDocumentTitle("Create account — Flow Board");
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: "", email: "", password: "", confirm: "" });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof form, string>>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  function validate() {
    const next: typeof errors = {};
    const username = form.username.trim();
    if (username.length < 3) next.username = "Username must be at least 3 characters.";
    else if (username.length > 30) next.username = "Username must be 30 characters or fewer.";
    else if (!USERNAME_RE.test(username)) next.username = "Use letters, numbers, dots, dashes or underscores.";
    if (!EMAIL_RE.test(form.email.trim())) next.email = "Enter a valid email address.";
    if (!PASSWORD_RULES.every((r) => r.test(form.password))) next.password = "Your password does not meet all requirements.";
    if (form.confirm !== form.password) next.confirm = "Passwords do not match.";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setServerError(null);
    if (!validate()) return;
    setSubmitting(true);
    try {
      await register({ username: form.username.trim(), email: form.email.trim(), password: form.password });
      navigate("/app", { replace: true });
    } catch (err) {
      setServerError(errorMessage(err, "We could not create your account. Please try again."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Set up your workspace in under a minute."
      footer={
        <>
          Already have an account?{" "}
          <Link to="/login" className="font-semibold text-primary hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-5" aria-label="Create account">
        {serverError && <Alert>{serverError}</Alert>}
        <Field label="Username" htmlFor="signup-username" error={errors.username} hint={errors.username ? undefined : "3–30 characters. Teammates invite you by this name."}>
          <input id="signup-username" className="input" autoComplete="username" autoFocus value={form.username} aria-invalid={!!errors.username} onChange={(e) => set("username")(e.target.value)} />
        </Field>
        <Field label="Email" htmlFor="signup-email" error={errors.email}>
          <input id="signup-email" type="email" className="input" autoComplete="email" value={form.email} aria-invalid={!!errors.email} onChange={(e) => set("email")(e.target.value)} />
        </Field>
        <Field label="Password" htmlFor="signup-password" error={errors.password}>
          <PasswordInput id="signup-password" value={form.password} onChange={set("password")} autoComplete="new-password" invalid={!!errors.password} />
          <ul className="mt-2 grid gap-1.5 text-xs" aria-label="Password requirements">
            {PASSWORD_RULES.map((rule) => {
              const ok = rule.test(form.password);
              return (
                <li key={rule.id} className={`flex items-center gap-2 ${ok ? "text-green" : "text-muted"}`}>
                  {ok ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Circle className="h-3 w-3" aria-hidden="true" />}
                  {rule.label}
                </li>
              );
            })}
          </ul>
        </Field>
        <Field label="Confirm password" htmlFor="signup-confirm" error={errors.confirm}>
          <PasswordInput id="signup-confirm" value={form.confirm} onChange={set("confirm")} autoComplete="new-password" invalid={!!errors.confirm} />
        </Field>
        <button type="submit" className="btn-primary btn-lg w-full" disabled={submitting}>
          {submitting && <Spinner />} {submitting ? "Creating account…" : "Create account"}
        </button>
        <p className="text-center text-xs text-muted">
          By creating an account you agree to our <Link to="/privacy" className="text-primary hover:underline">Privacy Policy</Link>.
        </p>
      </form>
    </AuthShell>
  );
}
