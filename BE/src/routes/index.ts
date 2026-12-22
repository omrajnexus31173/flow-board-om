import { Router } from "express";
import rateLimit from "express-rate-limit";
import { config } from "../config.js";
import { diagnoseCaCert } from "../db/tls.js";
import { asyncHandler } from "../lib/http.js";
import { authenticate } from "../middleware/auth.js";
import * as auth from "../controllers/auth.controller.js";
import * as ws from "../controllers/workspace.controller.js";
import { submitContact } from "../controllers/contact.controller.js";

/** `authLimit` is only overridden by tests; production uses the configured limit. */
export function buildRouter(options: { authLimit?: number } = {}): Router {
  const api = Router();

  api.get("/health", (_req, res) => {
    // Reports only whether the database CA is configured and parseable. Never the certificate or any secret.
    res.json({
      message: "Flow Board API is running",
      status: "ok",
      database: { tls: { caCert: diagnoseCaCert(config.databaseCaCert).status } },
    });
  });

  // ---- Auth (rate limited against brute force) ----
  const authLimiter = rateLimit({
    windowMs: config.rateLimit.windowMs,
    limit: options.authLimit ?? config.rateLimit.max,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler: (_req, res) =>
      res.status(429).json({ error: { code: "rate_limited", message: "Too many attempts. Please try again later." } }),
  });
  const authRouter = Router();
  authRouter.post("/register", authLimiter, asyncHandler(auth.register));
  authRouter.post("/login", authLimiter, asyncHandler(auth.login));
  authRouter.post("/refresh-token", asyncHandler(auth.refresh));
  authRouter.post("/logout", asyncHandler(auth.logout));
  authRouter.get("/me", authenticate, asyncHandler(auth.me));
  api.use("/auth", authRouter);

  api.post(
    "/contact",
    rateLimit({ windowMs: config.rateLimit.windowMs, limit: 10, standardHeaders: "draft-7", legacyHeaders: false }),
    asyncHandler(submitContact),
  );

  // ---- Protected workspace routes ----
  const protectedRouter = Router();
  protectedRouter.use(["/org", "/board", "/card"], authenticate);

  protectedRouter.get("/org/", asyncHandler(ws.orgs.list));
  protectedRouter.post("/org/create", asyncHandler(ws.orgs.create));
  protectedRouter.get("/org/dashboard/summary", asyncHandler(ws.orgs.summary));
  protectedRouter.get("/org/:id", asyncHandler(ws.orgs.get));
  protectedRouter.patch("/org/:id", asyncHandler(ws.orgs.update));
  protectedRouter.delete("/org/:id", asyncHandler(ws.orgs.remove));
  protectedRouter.get("/org/:id/members", asyncHandler(ws.orgs.members));
  protectedRouter.post("/org/:orgId/invite", asyncHandler(ws.orgs.invite));
  protectedRouter.delete("/org/:id/:userId", asyncHandler(ws.orgs.removeMember));

  protectedRouter.post("/board/:orgId", asyncHandler(ws.boards.create));
  protectedRouter.get("/board/:orgId/list", asyncHandler(ws.boards.list));
  protectedRouter.get("/board/item/:boardId", asyncHandler(ws.boards.get));
  protectedRouter.delete("/board/:boardId", asyncHandler(ws.boards.remove));

  protectedRouter.post("/card/:boardId", asyncHandler(ws.cards.create));
  protectedRouter.get("/card/:boardId/list", asyncHandler(ws.cards.list));
  protectedRouter.patch("/card/:cardId/status", asyncHandler(ws.cards.updateStatus));
  protectedRouter.patch("/card/:cardId", asyncHandler(ws.cards.update));
  protectedRouter.delete("/card/:cardId", asyncHandler(ws.cards.remove));

  api.use(protectedRouter);

  // Unknown API routes get a structured 404 instead of the SPA fallback.
  api.use((_req, res) => {
    // Unknown API routes are a 404 regardless of authentication.
    res.status(404).json({ error: { code: "not_found", message: "Route not found" } });
  });

  return api;
}
