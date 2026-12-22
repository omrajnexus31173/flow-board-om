import type { Request, Response } from "express";
import { authService, type RequestMeta } from "../services/auth.service.js";
import { userRepo } from "../repositories/user.repository.js";
import { errors } from "../lib/errors.js";
import { validator, EMAIL_PATTERN, USERNAME_PATTERN } from "../lib/validate.js";
import { clearRefreshCookie, setRefreshCookie, toPublicUser } from "../lib/http.js";
import { config } from "../config.js";

function meta(req: Request): RequestMeta {
  return { ip: req.ip ?? null, userAgent: req.headers["user-agent"]?.slice(0, 255) ?? null };
}

function sendAuth(res: Response, status: number, result: { user: any; accessToken: string; refreshToken: string }) {
  setRefreshCookie(res, result.refreshToken);
  res.status(status).json({ user: toPublicUser(result.user), accessToken: result.accessToken });
}

export async function register(req: Request, res: Response) {
  const v = validator(req.body);
  const username = v.string("username", { min: 3, max: 30, pattern: USERNAME_PATTERN, patternMessage: "username may contain letters, numbers, dots, dashes and underscores" });
  const email = v.string("email", { max: 254, pattern: EMAIL_PATTERN, patternMessage: "email must be valid" });
  const password = v.password("password", 8, 128);
  v.check();
  if (!(/[A-Za-z]/.test(password) && /\d/.test(password))) {
    throw errors.badRequest("Password must include at least one letter and one number", "validation_failed");
  }
  const result = await authService.register({ username, email, password }, meta(req));
  sendAuth(res, 201, result);
}

export async function login(req: Request, res: Response) {
  const v = validator(req.body);
  const identifier = v.string("email", { required: false, max: 254 }) || v.string("username", { required: false, max: 254 });
  const password = v.password("password", 1, 128);
  if (!identifier) throw errors.badRequest("Email or username is required", "validation_failed");
  v.check();
  const result = await authService.login({ identifier, password }, meta(req));
  sendAuth(res, 200, result);
}

export async function refresh(req: Request, res: Response) {
  const token = req.cookies?.[config.cookieName];
  const result = await authService.refresh(token, meta(req));
  setRefreshCookie(res, result.refreshToken);
  res.json({ user: toPublicUser(result.user), accessToken: result.accessToken });
}

export async function logout(req: Request, res: Response) {
  await authService.logout(req.cookies?.[config.cookieName]);
  clearRefreshCookie(res);
  res.status(204).end();
}

export async function me(req: Request, res: Response) {
  const user = await userRepo.findById(req.auth!.id);
  if (!user) throw errors.unauthorized("User not found");
  res.json({ user: toPublicUser(user) });
}

