import { describe, it, expect } from "vitest";
import { screen, waitFor, fireEvent, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Routes, Route } from "react-router-dom";
import { renderWithProviders, mockFetch } from "./render";
import { RequireAuth, GuestOnly } from "../components/route-guards";
import { PublicLayout } from "../components/public-layout";
import { Login, Signup } from "../pages/public/AuthPages";
import Landing from "../pages/public/Landing";
import { Contact } from "../pages/public/Pages";
import { ThemeToggle } from "../components/brand";
import { useTheme } from "../lib/theme";

const unauthenticated = {
  "POST /api/auth/refresh-token": () => ({ status: 401, json: { error: { code: "unauthorized", message: "Refresh token missing" } } }),
};

describe("public website", () => {
  it("renders the landing page hero, features and primary calls to action", async () => {
    mockFetch(unauthenticated);
    renderWithProviders(
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<Landing />} />
        </Route>
      </Routes>,
      { route: "/" },
    );
    expect(await screen.findByRole("heading", { name: /plan work that/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /get started free/i })).toHaveAttribute("href", "/signup");
    expect(screen.getByRole("heading", { name: /everything your team needs/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /questions teams ask us/i })).toBeInTheDocument();
  });

  it("shows primary navigation with a Features menu on the public layout", async () => {
    mockFetch(unauthenticated);
    renderWithProviders(
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<Landing />} />
        </Route>
      </Routes>,
    );
    const nav = await screen.findByRole("navigation", { name: /primary/i });
    expect(nav).toHaveTextContent("Pricing");
    expect(nav).toHaveTextContent("FAQ");
    const features = within(nav).getByRole("button", { name: /features/i });
    await userEvent.click(features);
    expect(features).toHaveAttribute("aria-expanded", "true");
    expect(within(nav).getByRole("link", { name: /kanban boards/i })).toBeInTheDocument();
  });

  it("validates the contact form before sending and submits to the real API", async () => {
    const spy = mockFetch({
      "POST /api/contact": () => ({ status: 201, json: { message: "Thanks, we received your message and will reply by email." } }),
    });
    renderWithProviders(<Contact />, { route: "/contact" });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /send message/i }));
    expect(await screen.findByText(/please enter your name/i)).toBeInTheDocument();
    expect(spy).not.toHaveBeenCalledWith(expect.stringContaining("/api/contact"), expect.anything());

    await user.type(screen.getByLabelText(/^name$/i), "Ana");
    await user.type(screen.getByLabelText(/^email$/i), "ana@example.com");
    await user.type(screen.getByLabelText(/^message$/i), "Tell me about team onboarding.");
    await user.click(screen.getByRole("button", { name: /send message/i }));
    expect(await screen.findByText(/we received your message/i)).toBeInTheDocument();
  });
});

describe("authentication pages", () => {
  it("login validates required fields and shows server errors without leaking which field is wrong", async () => {
    mockFetch({
      ...unauthenticated,
      "POST /api/auth/login": () => ({ status: 401, json: { error: { code: "invalid_credentials", message: "Invalid email, username, or password" } } }),
    });
    renderWithProviders(
      <Routes>
        <Route element={<GuestOnly />}>
          <Route path="/login" element={<Login />} />
        </Route>
      </Routes>,
      { route: "/login" },
    );
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /^log in$/i }));
    expect(await screen.findByText(/enter your email address or username/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/email or username/i), "someone");
    await user.type(screen.getByLabelText(/^password$/i), "wrongpass");
    await user.click(screen.getByRole("button", { name: /^log in$/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email, username, or password");
  });

  it("password visibility control toggles the input type", async () => {
    mockFetch(unauthenticated);
    renderWithProviders(
      <Routes>
        <Route path="/login" element={<Login />} />
      </Routes>,
      { route: "/login" },
    );
    const input = await screen.findByLabelText(/^password$/i);
    expect(input).toHaveAttribute("type", "password");
    await userEvent.click(screen.getByRole("button", { name: /show password/i }));
    expect(input).toHaveAttribute("type", "text");
  });

  it("signup enforces password requirements and confirmation match", async () => {
    mockFetch(unauthenticated);
    renderWithProviders(
      <Routes>
        <Route path="/signup" element={<Signup />} />
      </Routes>,
      { route: "/signup" },
    );
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(/^username$/i), "ab");
    await user.type(screen.getByLabelText(/^email$/i), "not-an-email");
    await user.type(screen.getByLabelText(/^password$/i), "short");
    await user.type(screen.getByLabelText(/confirm password/i), "different");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(await screen.findByText(/at least 3 characters/i)).toBeInTheDocument();
    expect(screen.getByText(/enter a valid email/i)).toBeInTheDocument();
    expect(screen.getByText(/passwords do not match/i)).toBeInTheDocument();
    expect(screen.getByText(/at least 8 characters/i)).toBeInTheDocument();
  });
});

describe("protected routes", () => {
  it("redirects anonymous visitors from the workspace to login", async () => {
    mockFetch(unauthenticated);
    renderWithProviders(
      <Routes>
        <Route element={<RequireAuth />}>
          <Route path="/app" element={<p>Secret workspace</p>} />
        </Route>
        <Route path="/login" element={<p>Login page</p>} />
      </Routes>,
      { route: "/app" },
    );
    expect(await screen.findByText("Login page")).toBeInTheDocument();
    expect(screen.queryByText("Secret workspace")).not.toBeInTheDocument();
  });

  it("makes no refresh request for anonymous visitors (no session hint cookie)", async () => {
    const spy = mockFetch({});
    renderWithProviders(
      <Routes>
        <Route element={<GuestOnly />}>
          <Route path="/login" element={<p>Log in here</p>} />
        </Route>
      </Routes>,
      { route: "/login" },
    );
    expect(await screen.findByText("Log in here")).toBeInTheDocument();
    expect(spy.mock.calls.some(([url]) => String(url).includes("/api/auth/refresh-token"))).toBe(false);
  });

  it("lets a valid refresh cookie restore the session on page load", async () => {
    document.cookie = "fb_session=1; path=/";
    mockFetch({
      "POST /api/auth/refresh-token": () => ({
        status: 200,
        json: { user: { id: "u1", username: "ada", role: "user" }, accessToken: "tok" },
      }),
    });
    renderWithProviders(
      <Routes>
        <Route element={<RequireAuth />}>
          <Route path="/app" element={<p>Welcome back</p>} />
        </Route>
      </Routes>,
      { route: "/app" },
    );
    expect(await screen.findByText("Welcome back")).toBeInTheDocument();
    document.cookie = "fb_session=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
  });
});

describe("theme", () => {
  function Probe() {
    const { resolved } = useTheme();
    return <p>resolved:{resolved}</p>;
  }

  it("switches the document to dark mode and persists the choice", async () => {
    mockFetch(unauthenticated);
    renderWithProviders(
      <>
        <ThemeToggle />
        <Probe />
      </>,
    );
    await userEventClick("Dark theme");
    await waitFor(() => expect(document.documentElement).toHaveClass("dark"));
    expect(localStorage.getItem("flowboard.theme")).toBe("dark");
    await userEventClick("Light theme");
    await waitFor(() => expect(document.documentElement).not.toHaveClass("dark"));
  });
});

async function userEventClick(label: string) {
  const el = screen.getByRole("radio", { name: label });
  fireEvent.click(el);
}

