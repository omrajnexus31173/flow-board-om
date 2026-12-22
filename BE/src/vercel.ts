import type { IncomingMessage, ServerResponse } from "node:http";
import type { Express } from "express";
import { config } from "./config.js";
import { initDatabase } from "./db/index.js";
import { diagnoseCaCert } from "./db/tls.js";
import { createApp } from "./app.js";
import { sessionRepo } from "./repositories/session.repository.js";

/**
 * Serverless entrypoint (Vercel Node runtime). The database connection and the
 * Express app are created once per warm instance. If startup fails, the next
 * request retries instead of caching the failure.
 */
let ready: Promise<Express> | null = null;

function boot(): Promise<Express> {
  if (!ready) {
    ready = (async () => {
      const ca = diagnoseCaCert(config.databaseCaCert);
      console.log(`[boot] database TLS: caCert=${ca.status} certificates=${ca.certificates}`);
      await initDatabase(config.databaseUrl, { sslCa: config.databaseCaCert || undefined });
      await sessionRepo.deleteExpired();
      return createApp();
    })().catch((err) => {
      ready = null;
      throw err;
    });
  }
  return ready;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const app = await boot();
    app(req, res);
  } catch (err) {
    console.error("[boot] failed to start", err instanceof Error ? err.message : err);
    res.statusCode = 503;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: { code: "service_unavailable", message: "Service is temporarily unavailable" } }));
  }
}
