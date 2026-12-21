import type { NextFunction, Request, Response } from "express";
import { verifyAccessToken } from "../lib/tokens.js";
import { errors, sendError, AppError } from "../lib/errors.js";
import { sessionRepo } from "../repositories/session.repository.js";
import type { AuthUser } from "../types.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthUser;
    }
  }
}

/** Verifies the Bearer access token and confirms its session is still active. */
export function authenticate(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization ?? "";
  if (!header.startsWith("Bearer ")) {
    return sendError(res, errors.unauthorized("Missing bearer token"));
  }
  const result = verifyAccessToken(header.slice(7));
  if (!result.ok) {
    return sendError(
      res,
      new AppError(
        result.reason === "expired" ? "Access token expired" : "Invalid access token",
        401,
        result.reason === "expired" ? "token_expired" : "invalid_token",
      ),
    );
  }
  const session = sessionRepo.findById(result.payload.sid);
  const now = new Date().toISOString().slice(0, 19).replace("T", " ");
  if (!session || session.revoked || session.user_id !== result.payload.sub || session.expires_at <= now) {
    return sendError(res, new AppError("Session is no longer active", 401, "session_revoked"));
  }
  req.auth = {
    id: result.payload.sub,
    role: result.payload.role,
    sessionId: result.payload.sid,
  };
  next();
}
