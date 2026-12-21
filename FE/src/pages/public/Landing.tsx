import { Link } from "react-router-dom";
import { ArrowRight, Check, Columns3, LayoutDashboard, Users, Zap, ShieldCheck, Smartphone } from "lucide-react";
import { useDocumentTitle } from "../../lib/use-document-title";

const FEATURES = [
  {
    icon: Columns3,
    title: "Kanban that matches how work moves",
    body: "Every task flows through three clear stages: Up Next, In Progress and Done. Drag a card across columns and the change is saved instantly.",
  },
  {
    icon: LayoutDashboard,
    title: "Boards for every initiative",
    body: "Create as many boards as you need inside an organization. Keep launches, bug triage and weekly routines apart without losing sight of the big picture.",
  },
  {
    icon: Users,
    title: "Organizations and teammates",
    body: "Invite colleagues by username. Admins manage members and settings, while everyone else focuses on the work in front of them.",
  },
  {
    icon: ShieldCheck,
    title: "Private by default",
    body: "Your workspace is only visible to its members. Access is checked on every request, so one team never sees another team's work.",
  },
  {
    icon: Zap,
    title: "Fast, focused interface",
    body: "A calm layout with light and dark themes, keyboard-friendly dialogs and no clutter. Open a board and start moving work right away.",
  },
  {
    icon: Smartphone,
    title: "Works on every screen",
    body: "Plan on a laptop, update a card from your phone. The board adapts to tablets and phones without losing any functionality.",
  },
];

const STEPS = [
  { n: "01", title: "Create your account", body: "Sign up with a username, email and password. It takes less than a minute." },
  { n: "02", title: "Start an organization", body: "Name your team or company. You become its admin and can invite members by username." },
  { n: "03", title: "Build boards and cards", body: "Add boards for each project, then capture tasks as cards and move them as work progresses." },
];

const PLANS = [
  {
    name: "Starter",
    price: "Free",
    body: "For individuals and small teams getting organized.",
    items: ["Unlimited personal workspace", "Organizations and member invites", "Multiple Kanban boards", "Light and dark themes"],
    cta: "Create free account",
    to: "/signup",
    highlight: false,
  },
  {
    name: "Team",
    price: "Talk to us",
    body: "For growing teams that need help with rollout and support.",
    items: ["Everything in Starter", "Onboarding for your organization", "Priority email support", "Custom rollout guidance"],
    cta: "Contact sales",
    to: "/contact",
    highlight: true,
  },
];

const FAQ = [
  { q: "Is Flow Board free to use?", a: "Yes. The Starter plan includes organizations, boards, cards and member invites at no cost." },
  { q: "How do teammates join my organization?", a: "Admins invite registered users by their username. Invited users see the organization in their workspace straight away." },
  { q: "Who can delete boards or members?", a: "Organization admins manage boards, members and settings. Card creators can remove their own cards." },
  { q: "Is my data stored securely?", a: "Passwords are hashed, sessions use short-lived access tokens with rotating refresh tokens in httpOnly cookies, and every request is authorized." },
];

export default function Landing() {
  useDocumentTitle("Flow Board — Plan work that moves");
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-16 sm:px-6 md:pt-24 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:pb-24">
          <div className="max-w-xl">
            <p className="eyebrow">Team work, organized</p>
            <h1 className="mt-4 text-4xl leading-[1.08] sm:text-5xl lg:text-6xl">
              Plan work that <span className="text-primary">moves</span> forward every day.
            </h1>
            <p className="mt-6 text-lg leading-relaxed text-ink-2">
              Flow Board turns scattered tasks into clear boards your whole team can see. Organize work by team, track every
              card from idea to done, and keep everyone aligned without another status meeting.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link to="/signup" className="btn-primary btn-lg">
                Get started free <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link to="/login" className="btn-secondary btn-lg">
                I already have an account
              </Link>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
              <li className="flex items-center gap-2"><Check className="h-4 w-4 text-green" aria-hidden="true" />No credit card required</li>
              <li className="flex items-center gap-2"><Check className="h-4 w-4 text-green" aria-hidden="true" />Light and dark themes</li>
            </ul>
          </div>
          <BoardPreview />
        </div>
      </section>

      {/* Features */}
      <section id="kanban" className="scroll-mt-20 border-t border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="max-w-2xl">
            <p className="eyebrow">Features</p>
            <h2 className="mt-3 text-3xl sm:text-4xl">Everything your team needs to stay on track</h2>
            <p className="mt-4 text-lg text-ink-2">
              Simple building blocks: organizations, boards and cards. Each one does one job well.
            </p>
          </div>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} id={f.title.startsWith("Organizations") ? "team" : undefined} className="card-surface p-6 transition-shadow hover:shadow-pop">
                <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary-soft text-primary">
                  <f.icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-5 text-lg">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <p className="eyebrow">How it works</p>
            <h2 className="mt-3 text-3xl sm:text-4xl">From sign-up to your first board in minutes</h2>
          </div>
          <ol className="mt-12 grid gap-8 md:grid-cols-3">
            {STEPS.map((s) => (
              <li key={s.n} className="relative border-t-2 border-primary pt-6">
                <span className="font-mono text-sm text-primary">{s.n}</span>
                <h3 className="mt-3 text-xl">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Pricing teaser */}
      <section id="pricing" className="scroll-mt-20 border-t border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="max-w-2xl">
            <p className="eyebrow">Pricing</p>
            <h2 className="mt-3 text-3xl sm:text-4xl">Start free, scale when you are ready</h2>
          </div>
          <div className="mt-12 grid gap-6 md:grid-cols-2">
            {PLANS.map((p) => (
              <PlanCard key={p.name} plan={p} />
            ))}
          </div>
          <p className="mt-6 text-sm text-muted">
            See the full comparison on the <Link to="/pricing" className="font-semibold text-primary hover:underline">pricing page</Link>.
          </p>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-20 py-20">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <p className="eyebrow">FAQ</p>
            <h2 className="mt-3 text-3xl sm:text-4xl">Questions teams ask us</h2>
            <p className="mt-4 text-muted">
              Can't find an answer? <Link to="/contact" className="font-semibold text-primary hover:underline">Send us a message</Link>.
            </p>
          </div>
          <div className="divide-y divide-line border-y border-line">
            {FAQ.map((item) => (
              <details key={item.q} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left text-base font-semibold text-ink">
                  {item.q}
                  <span className="text-muted transition-transform group-open:rotate-45" aria-hidden="true">+</span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="px-4 pb-20 sm:px-6">
        <div className="mx-auto max-w-6xl overflow-hidden rounded-xl bg-navy px-6 py-14 text-center sm:px-12">
          <h2 className="text-3xl text-white sm:text-4xl">Give your next project a clear flow</h2>
          <p className="mx-auto mt-4 max-w-xl text-white/70">
            Create your account, invite your team and open your first board in minutes.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link to="/signup" className="btn bg-white text-navy hover:bg-white/90 btn-lg">
              Create your account
            </Link>
            <Link to="/contact" className="btn border border-white/25 text-white hover:bg-white/10 btn-lg">
              Talk to us
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

function PlanCard({ plan }: { plan: (typeof PLANS)[number] }) {
  return (
    <div className={`card-surface flex flex-col p-7 ${plan.highlight ? "ring-2 ring-primary/40" : ""}`}>
      <div className="flex items-center justify-between">
        <h3 className="text-xl">{plan.name}</h3>
        {plan.highlight && <span className="rounded-full bg-primary-soft px-2.5 py-1 text-xs font-semibold text-primary">For teams</span>}
      </div>
      <p className="mt-2 text-3xl font-semibold font-display">{plan.price}</p>
      <p className="mt-2 text-sm text-muted">{plan.body}</p>
      <ul className="mt-6 space-y-3 text-sm text-ink-2">
        {plan.items.map((i) => (
          <li key={i} className="flex items-start gap-2.5">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-green" aria-hidden="true" />
            {i}
          </li>
        ))}
      </ul>
      <Link to={plan.to} className={`${plan.highlight ? "btn-primary" : "btn-secondary"} mt-8`}>
        {plan.cta}
      </Link>
    </div>
  );
}

/** Static product illustration for the hero. Decorative only. */
function BoardPreview() {
  const columns = [
    { title: "Up Next", dot: "bg-[#a3a7b7]", cards: ["Draft onboarding emails", "Review pricing copy"] },
    { title: "In Progress", dot: "bg-[#eeb95c]", cards: ["Build invite flow", "Set up reminders"] },
    { title: "Done", dot: "bg-[#53bd91]", cards: ["Create team workspace"] },
  ];
  return (
    <div className="relative" aria-hidden="true">
      <div className="absolute -inset-6 -z-10 rounded-[2rem] bg-primary-soft/70 blur-2xl" />
      <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-pop">
        <div className="flex items-center gap-2 border-b border-line bg-surface-2 px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-[#f5a53a]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#36aa78]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#3a63f3]" />
          <span className="ml-3 text-xs font-medium text-muted">Q3 Launch · Board</span>
        </div>
        <div className="grid gap-3 p-4 sm:grid-cols-3">
          {columns.map((col) => (
            <div key={col.title} className="rounded-lg bg-canvas p-3">
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-ink-2">
                <span className={`h-2 w-2 rounded-full ${col.dot}`} />
                {col.title}
                <span className="ml-auto text-muted">{col.cards.length}</span>
              </div>
              <div className="space-y-2">
                {col.cards.map((c) => (
                  <div key={c} className="rounded-md border border-line bg-surface p-3 text-xs font-medium text-ink shadow-sm">
                    {c}
                    <div className="mt-3 flex items-center gap-1.5">
                      <span className="h-5 w-5 rounded-full bg-primary-soft" />
                      <span className="h-1.5 w-12 rounded-full bg-line" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
