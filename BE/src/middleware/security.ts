import type { NextFunction, Request, Response } from "express";
import { config } from "../config.js";
import { errors, sendError } from "../lib/errors.js";

/**
 * Origin protection for state-changing requests. Browsers always send an
 * Origin header on cross-site POST/PATCH/DELETE. If one is present it must be
 * the same host as the API or an explicitly configured client origin.
 */
export function originGuard(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return next();
  const origin = req.headers.origin;
  if (!origin) return next();

  const host = req.headers.host ?? "";
  let originHost = "";
  try {
    originHost = new URL(origin).host;
  } catch {
    return sendError(res, errors.forbidden("Invalid request origin"));
  }
  if (originHost === host || config.clientOrigins.includes(origin)) return next();
  return sendError(res, errors.forbidden("Request origin is not allowed"));
}

/** Browser CORS allowlist. Credentials are only allowed for configured origins. */
export function corsOriginCheck(origin: string | undefined, cb: (err: Error | null, allow?: boolean) => void): void {
  if (!origin) return cb(null, true);
  cb(null, config.clientOrigins.includes(origin));
}

/** Converts express.json parse failures into structured 400 responses. */
export function jsonErrorHandler(err: any, _req: Request, res: Response, next: NextFunction): void {
  if (err && err.type === "entity.parse.failed") {
    return sendError(res, errors.badRequest("Malformed JSON body", "malformed_json"));
  }
  if (err && err.type === "entity.too.large") {
    return sendError(res, errors.badRequest("Request body is too large", "payload_too_large"));
  }
  next(err);
}
