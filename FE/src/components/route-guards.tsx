import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { FullPageSpinner } from "./ui";

/** Private routes: anonymous visitors are sent to /login and returned afterwards. */
export function RequireAuth() {
  const { status, signedOut } = useAuth();
  const location = useLocation();
  if (status === "loading") return <FullPageSpinner label="Restoring your session" />;
  if (status === "anonymous") {
    // After an explicit sign-out, do not remember the page the user was on.
    const state = signedOut ? undefined : { from: location.pathname + location.search };
    return <Navigate to="/login" replace state={state} />;
  }
  return <Outlet />;
}

/**
 * Login/signup: signed-in users are redirected into the workspace.
 * If the login page was reached from a protected route, return there instead of /app.
 */
export function GuestOnly() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === "loading") return <FullPageSpinner />;
  if (status === "authenticated") {
    const from = (location.state as { from?: unknown } | null)?.from;
    const target = typeof from === "string" && from.startsWith("/app") ? from : "/app";
    return <Navigate to={target} replace />;
  }
  return <Outlet />;
}
