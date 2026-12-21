// Typed API client. The access token lives in memory only (never localStorage).
// The long-lived refresh token is an httpOnly cookie managed by the server.

export type CardStatus = "up_next" | "in_progress" | "done";
export type Role = "user" | "admin";

export interface PublicUser {
  id: string;
  username: string;
  role: Role;
}

export interface Organization {
  id: string;
  orgName: string;
  description: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Member {
  id: string;
  orgId: string;
  userId: { _id: string; id: string; username: string };
  username: string;
  role: Role;
  createdAt: string;
}

export interface Board {
  id: string;
  name: string;
  description: string;
  orgId: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Card {
  id: string;
  title: string;
  description: string;
  status: CardStatus;
  boardId: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardSummary {
  organizations: number;
  members: number;
  open: number;
  done: number;
}

export interface FieldError {
  field: string;
  message: string;
}

export class ApiError extends Error {
  status: number;
  code: string;
  details?: FieldError[];

  constructor(message: string, status: number, code: string, details?: FieldError[]) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let accessToken: string | null = null;
let refreshHandler: (() => Promise<boolean>) | null = null;
let sessionExpiredHandler: (() => void) | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

/** Registered by the auth provider: attempts a cookie-based token refresh. */
export function setRefreshHandler(fn: (() => Promise<boolean>) | null): void {
  refreshHandler = fn;
}

export function setSessionExpiredHandler(fn: (() => void) | null): void {
  sessionExpiredHandler = fn;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  auth?: boolean;
  signal?: AbortSignal;
  /** Internal: prevents an infinite refresh loop. */
  retried?: boolean;
}

async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, auth = true, signal, retried = false } = opts;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (auth && accessToken) headers.Authorization = `Bearer ${accessToken}`;

  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: "same-origin",
      signal,
    });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new ApiError("Network error. Check your connection and try again.", 0, "network_error");
  }

  if (res.status === 401 && auth && !retried && refreshHandler && path !== "/auth/refresh-token") {
    const refreshed = await refreshHandler();
    if (refreshed) return request<T>(path, { ...opts, retried: true });
    sessionExpiredHandler?.();
  }

  if (res.status === 204) return undefined as T;

  let data: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const err = (data as { error?: { message?: string; code?: string; details?: FieldError[] } } | null)?.error;
    throw new ApiError(
      err?.message ?? `Request failed (${res.status})`,
      res.status,
      err?.code ?? "http_error",
      err?.details,
    );
  }
  return data as T;
}

export interface AuthPayload {
  user: PublicUser;
  accessToken: string;
}

export const api = {
  health: () => request<{ message: string }>("/health", { auth: false }),

  register: (input: { username: string; email: string; password: string }) =>
    request<AuthPayload>("/auth/register", { method: "POST", body: input, auth: false }),
  login: (input: { email: string; password: string }) =>
    request<AuthPayload>("/auth/login", { method: "POST", body: input, auth: false }),
  refreshSession: () => request<AuthPayload>("/auth/refresh-token", { method: "POST", auth: false }),
  logout: () => request<void>("/auth/logout", { method: "POST", auth: false }),
  me: () => request<{ user: PublicUser }>("/auth/me"),

  submitContact: (input: { name: string; email: string; message: string }) =>
    request<{ message: string }>("/contact", { method: "POST", body: input, auth: false }),

  dashboardSummary: () => request<DashboardSummary>("/org/dashboard/summary"),
  listOrgs: () => request<{ organizations: Organization[] }>("/org/"),
  createOrg: (input: { orgName: string; description: string }) =>
    request<{ organization: Organization }>("/org/create", { method: "POST", body: input }),
  getOrg: (id: string) => request<{ organization: Organization }>(`/org/${id}`),
  updateOrg: (id: string, input: { orgName?: string; description?: string }) =>
    request<{ organization: Organization }>(`/org/${id}`, { method: "PATCH", body: input }),
  deleteOrg: (id: string) => request<void>(`/org/${id}`, { method: "DELETE" }),
  listMembers: (orgId: string) => request<{ members: Member[] }>(`/org/${orgId}/members`),
  inviteMember: (orgId: string, username: string) =>
    request<{ member: Member }>(`/org/${orgId}/invite`, { method: "POST", body: { username } }),
  removeMember: (orgId: string, userId: string) => request<void>(`/org/${orgId}/${userId}`, { method: "DELETE" }),

  listBoards: (orgId: string) => request<{ boards: Board[] }>(`/board/${orgId}/list`),
  createBoard: (orgId: string, input: { name: string; description: string }) =>
    request<{ board: Board }>(`/board/${orgId}`, { method: "POST", body: input }),
  getBoard: (boardId: string) => request<{ board: Board }>(`/board/item/${boardId}`),
  deleteBoard: (boardId: string) => request<void>(`/board/${boardId}`, { method: "DELETE" }),

  listCards: (boardId: string) => request<{ cards: Card[] }>(`/card/${boardId}/list`),
  createCard: (boardId: string, input: { title: string; description: string }) =>
    request<{ card: Card }>(`/card/${boardId}`, { method: "POST", body: input }),
  updateCard: (cardId: string, input: { title?: string; description?: string }) =>
    request<{ card: Card }>(`/card/${cardId}`, { method: "PATCH", body: input }),
  updateCardStatus: (cardId: string, status: CardStatus) =>
    request<{ card: Card }>(`/card/${cardId}/status`, { method: "PATCH", body: { status } }),
  deleteCard: (cardId: string) => request<void>(`/card/${cardId}`, { method: "DELETE" }),
};

/** Human-readable message for any thrown value. */
export function errorMessage(err: unknown, fallback = "Something went wrong"): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}
