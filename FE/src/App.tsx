import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import { PublicLayout } from "./components/public-layout";
import { AppShell } from "./components/app-shell";
import { GuestOnly, RequireAuth } from "./components/route-guards";
import { FullPageSpinner } from "./components/ui";

// Route-level code splitting keeps the first load small.
const Landing = lazy(() => import("./pages/public/Landing"));
const { About, Pricing, Faq, Contact, Privacy, NotFound } = {
  About: lazy(() => import("./pages/public/Pages").then((m) => ({ default: m.About }))),
  Pricing: lazy(() => import("./pages/public/Pages").then((m) => ({ default: m.Pricing }))),
  Faq: lazy(() => import("./pages/public/Pages").then((m) => ({ default: m.Faq }))),
  Contact: lazy(() => import("./pages/public/Pages").then((m) => ({ default: m.Contact }))),
  Privacy: lazy(() => import("./pages/public/Pages").then((m) => ({ default: m.Privacy }))),
  NotFound: lazy(() => import("./pages/public/Pages").then((m) => ({ default: m.NotFound }))),
};
const Login = lazy(() => import("./pages/public/AuthPages").then((m) => ({ default: m.Login })));
const Signup = lazy(() => import("./pages/public/AuthPages").then((m) => ({ default: m.Signup })));
const Dashboard = lazy(() => import("./pages/app/OrgPages").then((m) => ({ default: m.Dashboard })));
const Organizations = lazy(() => import("./pages/app/OrgPages").then((m) => ({ default: m.Organizations })));
const OrganizationDetail = lazy(() => import("./pages/app/OrgPages").then((m) => ({ default: m.OrganizationDetail })));
const Account = lazy(() => import("./pages/app/OrgPages").then((m) => ({ default: m.Account })));
const BoardPage = lazy(() => import("./pages/app/BoardPage"));

export default function App() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <Routes>
        <Route element={<GuestOnly />}>
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
        </Route>

        <Route element={<PublicLayout />}>
          <Route index element={<Landing />} />
          <Route path="about" element={<About />} />
          <Route path="pricing" element={<Pricing />} />
          <Route path="faq" element={<Faq />} />
          <Route path="contact" element={<Contact />} />
          <Route path="privacy" element={<Privacy />} />
          <Route path="*" element={<NotFound />} />
        </Route>

        <Route element={<RequireAuth />}>
          <Route element={<AppShell />}>
            <Route path="/app" element={<Dashboard />} />
            <Route path="/app/organizations" element={<Organizations />} />
            <Route path="/app/organizations/:orgId" element={<OrganizationDetail />} />
            <Route path="/app/organizations/:orgId/boards/:boardId" element={<BoardPage />} />
            <Route path="/app/account" element={<Account />} />
            <Route path="/app/*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
}
