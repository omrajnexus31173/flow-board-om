import type { NextFunction, Request, Response } from "express";
import { mapError, sendError } from "./errors.js";
import { config } from "../config.js";
import type { PublicUser, User } from "../types.js";

export type Handler = (req: Request, res: Response) => unknown | Promise<unknown>;

/** Wraps async handlers so rejected promises reach the centralized error handler. */
export function asyncHandler(fn: Handler) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve()
      .then(() => fn(req, res))
      .catch((err) => {
        if (!res.headersSent) sendError(res, mapError(err));
        else next(err);
      });
  };
}

export function toPublicUser(user: User): PublicUser {
  return { id: user.id, username: user.username, role: user.role };
}

export const REFRESH_COOKIE_PATH = "/api/auth";

export function setRefreshCookie(res: Response, token: string): void {
  res.cookie(config.cookieName, token, {
    httpOnly: true,
    secure: config.isProduction || config.crossOrigin,
    sameSite: config.crossOrigin ? "none" : "lax",
    path: REFRESH_COOKIE_PATH,
    maxAge: config.refreshTokenTtlSeconds * 1000,
  });
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(config.cookieName, {
    httpOnly: true,
    secure: config.isProduction || config.crossOrigin,
    sameSite: config.crossOrigin ? "none" : "lax",
    path: REFRESH_COOKIE_PATH,
  });
}

/** Coerces a route parameter to a string (Express types it as string | string[]). */
export function param(req: Request, name: string): string {
  const v = req.params[name];
  return Array.isArray(v) ? v[0] : v;
}
