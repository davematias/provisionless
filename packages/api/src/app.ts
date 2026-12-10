import { Hono } from "hono";
import { cors } from "hono/cors";
import { describeRoute, openAPIRouteHandler } from "hono-openapi";
import { z } from "zod";

import { registerAuthRoutes, type AuthDependencies } from "./auth/routes.ts";
import { SESSION_COOKIE, type AppEnv } from "./auth/session.ts";
import { registerContentRoutes } from "./content/routes.ts";
import type { ContentEntryStore, ContentTypeStore } from "./content/store.ts";
import { createRequestLogger, parseLogLevel, type LogLevel } from "./logging.ts";
import { SWAGGER_UI_HTML } from "./openapi/docs.ts";
import { jsonResponse } from "./openapi/helpers.ts";
import { registerUserRoutes } from "./users/routes.ts";

const HealthResponseSchema = z.object({ status: z.string() });

export interface AppDependencies extends AuthDependencies {
  contentTypes: ContentTypeStore;
  contentEntries: ContentEntryStore;
  corsAllowOrigins?: string[];
  logLevel?: LogLevel;
  logWrite?: (line: string) => void;
}

/**
 * Splits the CORS allowlist environment value, trimming blanks.
 */
export function parseAllowOrigins(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "");
}

/**
 * Reads the cookie SameSite setting, defaulting to `Lax` for anything other than `None`.
 */
export function parseCookieSameSite(value: string | undefined): "Lax" | "None" {
  return value === "None" ? "None" : "Lax";
}

/**
 * Builds the API with the supplied stores and configuration and registers every route.
 */
export function createApp(deps: AppDependencies): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.use(
    "*",
    createRequestLogger({
      level: deps.logLevel ?? parseLogLevel(undefined),
      write: deps.logWrite,
    }),
  );

  const origins = deps.corsAllowOrigins ?? [];
  if (origins.length > 0) {
    app.use("*", cors({ origin: origins, credentials: true, maxAge: 3600 }));
  }

  app.get(
    "/health",
    describeRoute({
      tags: ["Health"],
      summary: "Liveness check",
      operationId: "getHealth",
      responses: {
        200: jsonResponse(HealthResponseSchema, "Service is healthy"),
      },
    }),
    (c) => c.json({ status: "ok" }),
  );

  app.get("/docs", (c) => c.html(SWAGGER_UI_HTML));

  registerAuthRoutes(app, deps);
  registerUserRoutes(app, deps);
  registerContentRoutes(app, deps);

  app.get(
    "/openapi.json",
    openAPIRouteHandler(app, {
      exclude: ["/openapi.json", "/docs"],
      documentation: {
        openapi: "3.0.3",
        info: {
          title: "Provisionless API",
          version: "0.0.0",
          description: "Content, authentication, and user management API for Provisionless.",
        },
        components: {
          securitySchemes: {
            cookieAuth: {
              type: "apiKey",
              in: "cookie",
              name: SESSION_COOKIE,
              description: "Session cookie set by POST /auth/login.",
            },
          },
        },
      },
    }),
  );

  return app;
}

export type AppType = ReturnType<typeof createApp>;
