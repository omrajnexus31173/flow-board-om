import type { Response } from "express";

/** Application error with an HTTP status and a stable machine `code`. */
export class AppError extends Error {
  statusCode: number;
  code: string;
  details?: unknown;

  constructor(message: string, statusCode = 500, code = "internal_error", details?: unknown) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export const errors = {
  badRequest: (msg = "Bad request", code = "bad_request") => new AppError(msg, 400, code),
  unauthorized: (msg = "Authentication required") => new AppError(msg, 401, "unauthorized"),
  invalidCredentials: () => new AppError("Invalid email, username, or password", 401, "invalid_credentials"),
  forbidden: (msg = "You do not have permission to perform this action") =>
    new AppError(msg, 403, "forbidden"),
  notFound: (msg = "Resource not found") => new AppError(msg, 404, "not_found"),
  conflict: (msg = "Resource already exists") => new AppError(msg, 409, "conflict"),
  tooManyRequests: (msg = "Too many requests. Please try again later.") =>
    new AppError(msg, 429, "rate_limited"),
  internal: (msg = "An unexpected error occurred") => new AppError(msg, 500, "internal_error"),
};

/** Maps common database / framework errors to friendly AppErrors. */
export function mapError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  const e = err as { code?: string; message?: string };
  if (e?.code === "SQLITE_CONSTRAINT_UNIQUE" || e?.code === "23505") {
    return new AppError("A user with that username or email already exists", 409, "conflict");
  }
  // Internal details (SQL text, file paths) stay on the server; app.ts logs the original error.
  return new AppError("An unexpected error occurred", 500, "internal_error");
}

export function sendError(res: Response, err: AppError): void {
  if (res.headersSent) return;
  res.status(err.statusCode).json({
    error: {
      code: err.code,
      message: err.message,
      ...(err.details !== undefined ? { details: err.details } : {}),
    },
  });
}
