import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import fs from "node:fs";
import path from "node:path";
import { config } from "./config.js";
import { buildRouter } from "./routes/index.js";
import { corsOriginCheck, jsonErrorHandler, originGuard } from "./middleware/security.js";
import { mapError, sendError } from "./lib/errors.js";

/** Builds the Express app. Pure wiring: no listening, no DB opening. */
export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.isProduction ? 1 : false);

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        // Upgrading subresources to HTTPS only makes sense when the public site is HTTPS.
        directives: {
          "img-src": ["'self'", "data:", "https:"],
          "upgrade-insecure-requests": config.publicUrl.startsWith("https://") ? [] : null,
        },
      },
      crossOriginResourcePolicy: { policy: "same-origin" },
    }),
  );
  app.use(cors({ origin: corsOriginCheck, credentials: true, methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"] }));
  app.use(express.json({ limit: "100kb" }));
  app.use(jsonErrorHandler);
  app.use(cookieParser());
  app.use(originGuard);

  app.use("/api", buildRouter());

  // Serve the built SPA from the same origin in production (same-origin deploys).
  if (fs.existsSync(config.feDist)) {
    app.use(express.static(config.feDist, { index: false, maxAge: "1h" }));
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.sendFile(path.join(config.feDist, "index.html"));
    });
  }

  // Centralized error handler (must be last).
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const appErr = mapError(err);
    if (appErr.statusCode >= 500) console.error("[error]", err);
    sendError(res, appErr);
  });

  return app;
}
