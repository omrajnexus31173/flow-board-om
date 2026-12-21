import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Check, Compass, Heart, Mail, Target } from "lucide-react";
import { api, errorMessage } from "../../lib/api";
import { useDocumentTitle } from "../../lib/use-document-title";
import { Alert, Field, Spinner } from "../../components/ui";
import { EMAIL_RE } from "./validation";

function PageHero({ eyebrow, title, body }: { eyebrow: string; title: string; body: string }) {
  return (
    <section className="border-b border-line">
      <div className="mx-auto max-w-4xl px-4 py-20 text-center sm:px-6 md:py-24">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="mt-4 text-4xl sm:text-5xl">{title}</h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-ink-2">{body}</p>
      </div>
    </section>
  );
}

export function About() {
  useDocumentTitle("About Us — Flow Board");
  const values = [
    { icon: Target, title: "Clarity over volume", body: "We keep the model simple: organizations, boards and cards. Clear structure beats endless features." },
    { icon: Compass, title: "Shared direction", body: "Work is easier when everyone can see what is next, what is moving and what is finished." },
    { icon: Heart, title: "Respect for focus", body: "Flow Board stays calm and uncluttered, so people spend their attention on the work itself." },
  ];
  return (
    <>
      <PageHero
        eyebrow="About Us"
        title="We help teams see their work flow"
        body="Flow Board started from a simple frustration: important work gets lost between chat threads, spreadsheets and status meetings. We build a focused place where tasks have an owner, a stage and a clear next step."
      />
      <section className="mx-auto grid max-w-6xl gap-6 px-4 py-20 sm:px-6 md:grid-cols-3">
        {values.map((v) => (
          <div key={v.title} className="card-surface p-7">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary-soft text-primary">
              <v.icon className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="mt-5 text-xl">{v.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{v.body}</p>
          </div>
        ))}
      </section>
      <section className="border-t border-line bg-surface">
        <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
          <h2 className="text-3xl">Want to work this way?</h2>
          <p className="mt-4 text-ink-2">Create a free account and set up your first organization in minutes.</p>
          <Link to="/signup" className="btn-primary btn-lg mt-8">Get started free</Link>
        </div>
      </section>
    </>
  );
}

export function Pricing() {
  useDocumentTitle("Pricing — Flow Board");
  const rows = [
    ["Personal workspace", true, true],
    ["Organizations", "Unlimited", "Unlimited"],
    ["Kanban boards", "Unlimited", "Unlimited"],
    ["Member invites by username", true, true],
    ["Light and dark themes", true, true],
    ["Onboarding support", false, true],
    ["Priority email support", false, true],
  ] as const;
  return (
    <>
      <PageHero eyebrow="Pricing" title="Simple plans for every stage" body="Start free and keep the core workflow with no time limit. Talk to us when your team needs onboarding and support." />
      <section className="mx-auto max-w-4xl px-4 pb-20 sm:px-6">
        <div className="grid gap-6 md:grid-cols-2">
          <div className="card-surface p-7">
            <h2 className="text-xl">Starter</h2>
            <p className="mt-2 text-3xl font-semibold font-display">Free</p>
            <p className="mt-2 text-sm text-muted">Everything you need to organize a team's work.</p>
            <Link to="/signup" className="btn-secondary mt-6 w-full">Create free account</Link>
          </div>
          <div className="card-surface p-7 ring-2 ring-primary/40">
            <h2 className="text-xl">Team</h2>
            <p className="mt-2 text-3xl font-semibold font-display">Talk to us</p>
            <p className="mt-2 text-sm text-muted">Guided rollout and priority support for growing teams.</p>
            <Link to="/contact" className="btn-primary mt-6 w-full">Contact sales</Link>
          </div>
        </div>
        <div className="card-surface mt-10 overflow-x-auto">
          <table className="w-full min-w-[480px] text-left text-sm">
            <caption className="sr-only">Plan comparison</caption>
            <thead className="border-b border-line bg-surface-2 text-muted">
              <tr>
                <th scope="col" className="px-5 py-3 font-semibold">Feature</th>
                <th scope="col" className="px-5 py-3 font-semibold">Starter</th>
                <th scope="col" className="px-5 py-3 font-semibold">Team</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, a, b]) => (
                <tr key={label} className="border-b border-line last:border-0">
                  <th scope="row" className="px-5 py-3 font-medium text-ink-2">{label}</th>
                  <td className="px-5 py-3"><Cell value={a} /></td>
                  <td className="px-5 py-3"><Cell value={b} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function Cell({ value }: { value: boolean | string }) {
  if (typeof value === "string") return <span className="text-ink">{value}</span>;
  return value ? (
    <Check className="h-4 w-4 text-green" aria-label="Included" />
  ) : (
    <span className="text-muted" aria-label="Not included">—</span>
  );
}

export function Faq() {
  useDocumentTitle("FAQ — Flow Board");
  const items = [
    { q: "How do I create an organization?", a: "After signing in, open Organizations and choose New organization. You become its admin automatically." },
    { q: "How do I add a teammate?", a: "Open your organization and invite them by their Flow Board username. They must already have an account." },
    { q: "What are the three card statuses?", a: "Up Next holds upcoming work, In Progress is what people are working on now, and Done is finished work." },
    { q: "Can I move cards with the keyboard or on mobile?", a: "Yes. Drag cards with a mouse or touch, or open a card and change its status from the menu." },
    { q: "Who can delete things?", a: "Admins can delete boards, organizations and members. Card creators (and admins) can delete individual cards." },
    { q: "Is there a light theme?", a: "Yes. Use the theme switch in the header or workspace to choose light, dark or system." },
    { q: "How is my account protected?", a: "Passwords are hashed with bcrypt. Sessions use short-lived access tokens and rotating refresh tokens stored in httpOnly cookies." },
  ];
  return (
    <>
      <PageHero eyebrow="FAQ" title="Frequently asked questions" body="Quick answers about organizations, boards, cards and your account." />
      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <div className="divide-y divide-line border-y border-line">
          {items.map((item) => (
            <details key={item.q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                {item.q}
                <span className="text-muted transition-transform group-open:rotate-45" aria-hidden="true">+</span>
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-muted">{item.a}</p>
            </details>
          ))}
        </div>
        <p className="mt-10 text-center text-ink-2">
          Still have questions? <Link to="/contact" className="font-semibold text-primary hover:underline">Contact us</Link>.
        </p>
      </section>
    </>
  );
}

export function Contact() {
  useDocumentTitle("Contact — Flow Board");
  const [form, setForm] = useState({ name: "", email: "", message: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function validate() {
    const next: Record<string, string> = {};
    if (!form.name.trim()) next.name = "Please enter your name.";
    if (!EMAIL_RE.test(form.email.trim())) next.email = "Enter a valid email address.";
    if (form.message.trim().length < 10) next.message = "Message should be at least 10 characters.";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setServerError(null);
    setSuccess(null);
    if (!validate()) return;
    setSubmitting(true);
    try {
      const res = await api.submitContact({ name: form.name.trim(), email: form.email.trim(), message: form.message.trim() });
      setSuccess(res.message);
      setForm({ name: "", email: "", message: "" });
    } catch (err) {
      setServerError(errorMessage(err, "We could not send your message. Please try again."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <PageHero eyebrow="Contact" title="Let's talk about your team" body="Questions about Flow Board, onboarding or a rollout for your organization? Send us a note and we will reply by email." />
      <section className="mx-auto grid max-w-5xl gap-10 px-4 py-16 sm:px-6 md:grid-cols-[1fr_1.3fr]">
        <div>
          <h2 className="text-xl">Other ways to reach us</h2>
          <p className="mt-3 flex items-center gap-2 text-sm text-ink-2">
            <Mail className="h-4 w-4 text-primary" aria-hidden="true" /> Use the form and we will respond by email.
          </p>
          <p className="mt-6 text-sm text-muted">Existing customers can also find answers in the <Link to="/faq" className="text-primary hover:underline">FAQ</Link>.</p>
        </div>
        <form onSubmit={onSubmit} noValidate className="card-surface space-y-5 p-6 sm:p-8" aria-label="Contact form">
          {serverError && <Alert>{serverError}</Alert>}
          {success && <Alert tone="success">{success}</Alert>}
          <Field label="Name" htmlFor="contact-name" error={errors.name}>
            <input id="contact-name" className="input" autoComplete="name" value={form.name} aria-invalid={!!errors.name} aria-describedby={errors.name ? "contact-name-error" : undefined} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Email" htmlFor="contact-email" error={errors.email}>
            <input id="contact-email" type="email" className="input" autoComplete="email" value={form.email} aria-invalid={!!errors.email} aria-describedby={errors.email ? "contact-email-error" : undefined} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Field label="Message" htmlFor="contact-message" error={errors.message}>
            <textarea id="contact-message" className="textarea" rows={5} value={form.message} aria-invalid={!!errors.message} aria-describedby={errors.message ? "contact-message-error" : undefined} onChange={(e) => setForm({ ...form, message: e.target.value })} />
          </Field>
          <button type="submit" className="btn-primary btn-lg w-full" disabled={submitting}>
            {submitting && <Spinner />} {submitting ? "Sending…" : "Send message"}
          </button>
        </form>
      </section>
    </>
  );
}

export function Privacy() {
  useDocumentTitle("Privacy Policy — Flow Board");
  return (
    <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <p className="eyebrow">Legal</p>
      <h1 className="mt-3 text-4xl">Privacy Policy</h1>
      <p className="mt-2 text-sm text-muted">Last updated: 21 December 2026</p>
      <div className="mt-10 space-y-8 text-sm leading-relaxed text-ink-2">
        <section>
          <h2 className="text-xl">What we collect</h2>
          <p className="mt-2">We store the username, email address and a hashed password for your account. We also store the organizations, boards and cards you create, and the messages you send through the contact form.</p>
        </section>
        <section>
          <h2 className="text-xl">How we use it</h2>
          <p className="mt-2">Data is used to run Flow Board: signing you in, showing your organizations and boards to your teammates, and replying to contact requests. We do not sell personal data.</p>
        </section>
        <section>
          <h2 className="text-xl">Cookies and sessions</h2>
          <p className="mt-2">We use an httpOnly refresh cookie to keep you signed in. It is only sent to our authentication endpoints and is cleared when you log out. Your theme preference is stored in your browser.</p>
        </section>
        <section>
          <h2 className="text-xl">Access and deletion</h2>
          <p className="mt-2">Organization members can see that organization's boards and cards. To request deletion of your account or data, contact us through the <Link className="text-primary hover:underline" to="/contact">contact page</Link>.</p>
        </section>
      </div>
    </section>
  );
}

export function NotFound() {
  useDocumentTitle("Page not found — Flow Board");
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center">
      <p className="eyebrow">404</p>
      <h1 className="mt-3 text-4xl">This page doesn't exist</h1>
      <p className="mt-4 text-muted">The link may be broken or the page may have moved.</p>
      <div className="mt-8 flex gap-3">
        <Link to="/" className="btn-primary">Back to home</Link>
        <Link to="/app" className="btn-secondary">Open workspace</Link>
      </div>
    </section>
  );
}
