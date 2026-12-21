import { AppError } from "./errors.js";

export interface FieldError {
  field: string;
  message: string;
}

/** Small dependency-free validator. Each helper throws a 400 with field details. */
export class Validator {
  private errors: FieldError[] = [];

  constructor(private readonly body: Record<string, unknown>) {}

  string(
    field: string,
    opts: { required?: boolean; min?: number; max?: number; pattern?: RegExp; patternMessage?: string } = {},
  ): string {
    const raw = this.body?.[field];
    const { required = true, min = 0, max = Infinity } = opts;
    if (raw === undefined || raw === null || raw === "") {
      if (required) this.errors.push({ field, message: `${field} is required` });
      return "";
    }
    if (typeof raw !== "string") {
      this.errors.push({ field, message: `${field} must be a string` });
      return "";
    }
    const value = raw.trim();
    if (required && value.length === 0) {
      this.errors.push({ field, message: `${field} is required` });
    } else if (value.length < min) {
      this.errors.push({ field, message: `${field} must be at least ${min} characters` });
    } else if (value.length > max) {
      this.errors.push({ field, message: `${field} must be at most ${max} characters` });
    } else if (opts.pattern && value && !opts.pattern.test(value)) {
      this.errors.push({ field, message: opts.patternMessage ?? `${field} is invalid` });
    }
    return value;
  }

  /** Raw password: not trimmed, so leading/trailing spaces are preserved. */
  password(field: string, min = 8, max = 128): string {
    const raw = this.body?.[field];
    if (typeof raw !== "string" || raw.length === 0) {
      this.errors.push({ field, message: `${field} is required` });
      return "";
    }
    if (raw.length < min) this.errors.push({ field, message: `${field} must be at least ${min} characters` });
    if (raw.length > max) this.errors.push({ field, message: `${field} must be at most ${max} characters` });
    return raw;
  }

  /** Throws if any field failed validation. */
  check(): void {
    if (this.errors.length > 0) {
      throw new AppError("Validation failed", 400, "validation_failed", this.errors);
    }
  }
}

export function validator(body: unknown): Validator {
  return new Validator((body && typeof body === "object" ? body : {}) as Record<string, unknown>);
}

export const USERNAME_PATTERN = /^[A-Za-z0-9_.-]+$/;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
