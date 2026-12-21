export type UserRole = "user" | "admin";
export type MemberRole = "user" | "admin";
export type CardStatus = "up_next" | "in_progress" | "done";

export const CARD_STATUSES: CardStatus[] = ["up_next", "in_progress", "done"];

export interface User {
  id: string;
  username: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  username: string;
  role: UserRole;
}

export interface Session {
  id: string;
  userId: string;
  refreshTokenHash: string;
  ip: string | null;
  userAgent: string | null;
  revoked: boolean;
  expiresAt: string;
  createdAt: string;
}

export interface Organization {
  id: string;
  name: string;
  description: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Member {
  id: string;
  organizationId: string;
  userId: string;
  username: string;
  role: MemberRole;
  createdAt: string;
}

export interface Board {
  id: string;
  name: string;
  description: string;
  organizationId: string;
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

/** Authenticated request context attached by the auth middleware. */
export interface AuthUser {
  id: string;
  role: UserRole;
  sessionId: string;
}
