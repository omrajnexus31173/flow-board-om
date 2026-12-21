import type { ReactElement } from "react";
import { vi } from "vitest";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../lib/auth";
import { ThemeProvider } from "../lib/theme";

export const routerFuture = { v7_startTransition: true, v7_relativeSplatPath: true };

/** Renders UI inside the same providers the app uses, at a given URL. */
export function renderWithProviders(ui: ReactElement, { route = "/" }: { route?: string } = {}) {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[route]} future={routerFuture}>
        <AuthProvider>{ui}</AuthProvider>
      </MemoryRouter>
    </ThemeProvider>,
  );
}

/** Mocks fetch with a handler keyed by "METHOD /api/path". Unknown routes return 404. */
export function mockFetch(handlers: Record<string, (body: unknown) => { status: number; json?: unknown }>) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = new URL(String(input), "http://localhost");
    const method = (init?.method ?? "GET").toUpperCase();
    const key = `${method} ${url.pathname}`;
    const handler = handlers[key];
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    const result = handler ? handler(body) : { status: 404, json: { error: { code: "not_found", message: "Not found" } } };
    return new Response(result.json === undefined ? null : JSON.stringify(result.json), {
      status: result.status,
      headers: { "Content-Type": "application/json" },
    });
  });
}

