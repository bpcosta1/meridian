import { randomUUID } from "node:crypto";
import { existsSync, statSync } from "node:fs";
import { relative, resolve } from "node:path";
import type { OpenAPIHono } from "@hono/zod-openapi";
import { Scalar } from "@scalar/hono-api-reference";
import { and, eq } from "drizzle-orm";
import type { MiddlewareHandler } from "hono";
import { createBunWebSocket } from "hono/bun";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { tripMembers, trips } from "./db/schema";
import { forbidden, notFound, unauthorized } from "./lib/errors";
import { type AppDeps, type AppEnv, createRouter } from "./lib/openapi";
import { authenticateToken, extractBearerOrCookieToken } from "./middleware/auth";
import { errorHandler, notFoundHandler } from "./middleware/error-handler";
import { requestIdMiddleware } from "./middleware/request-id";
import { createAttachmentsRouter } from "./modules/attachments";
import { createAuthRouter } from "./modules/auth";
import { createBookingsRouter } from "./modules/bookings";
import { createChecklistsRouter } from "./modules/checklists";
import { createCollaboratorsRouter } from "./modules/collaborators";
import { createDaysRouter } from "./modules/days";
import { createExpensesRouter } from "./modules/expenses";
import { createGeoRouter } from "./modules/geo";
import { createHealthRouter } from "./modules/health";
import { createIngestRouter } from "./modules/ingest";
import { createStopsRouter } from "./modules/stops";
import { createSyncRouter } from "./modules/sync";
import { createTripsRouter } from "./modules/trips";

const { upgradeWebSocket, websocket } = createBunWebSocket();

export { websocket };

export const OPENAPI_DOC_CONFIG: Parameters<OpenAPIHono["getOpenAPI31Document"]>[0] = {
  openapi: "3.1.0",
  info: {
    title: "Meridian Trip Planner API",
    version: "0.1.0",
    description:
      "Open-source, self-hosted and hosted-ready API for map-first itinerary planning, real-time collaboration, encrypted booking wallet, shared expenses, offline delta sync, and geo routing.",
  },
  servers: [
    {
      url: "/",
      description: "Current server",
    },
  ],
  tags: [
    { name: "System", description: "Health and instance capability metadata" },
    { name: "Admin", description: "Self-hosted instance administration" },
    { name: "Auth", description: "Authentication, tokens, profile, and API keys" },
    { name: "Trips", description: "Trips, sharing, duplication, and ICS/GPX/JSON exports" },
    { name: "Collaborators", description: "Trip members and invitations" },
    { name: "Days", description: "Itinerary day buckets and ordering" },
    { name: "Stops", description: "Map stops, unscheduled inbox, and drag-and-drop ordering" },
    { name: "Bookings", description: "Encrypted travel wallet reservations" },
    { name: "Expenses", description: "Shared expenses, splits, and debt settlement" },
    { name: "Checklists", description: "Packing and to-do lists" },
    { name: "Attachments", description: "File and photo attachments" },
    { name: "Sync", description: "Offline-first delta sync for mobile and PWA clients" },
    { name: "Geo", description: "Place search, routing, weather, and day TSP optimization" },
    { name: "Ingest", description: "Smart extraction from confirmations, links, and notes" },
  ],
};

const wsTripAuthMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  const deps = c.get("deps");
  const token = c.req.query("token")?.trim() || extractBearerOrCookieToken(c);
  if (!token) {
    throw unauthorized("Authentication required");
  }

  const user = await authenticateToken(deps, token);
  if (!user) {
    throw unauthorized("Invalid or expired credentials");
  }

  const tripId = c.req.param("tripId");
  if (!tripId) {
    throw notFound("Trip ID missing");
  }

  const tripRows = await deps.db
    .select({ id: trips.id })
    .from(trips)
    .where(eq(trips.id, tripId))
    .limit(1);

  if (!tripRows[0]) {
    throw notFound("Trip not found");
  }

  const membershipRows = await deps.db
    .select({
      tripId: tripMembers.tripId,
      userId: tripMembers.userId,
      role: tripMembers.role,
    })
    .from(tripMembers)
    .where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.userId, user.id)))
    .limit(1);

  if (!membershipRows[0]) {
    throw forbidden("You do not have access to this trip");
  }

  c.set("user", user);
  c.set("tripMembership", membershipRows[0]);
  await next();
};

export function createApp(
  deps: AppDeps,
  options?: { extraRouters?: OpenAPIHono<AppEnv>[] },
): OpenAPIHono<AppEnv> {
  const app = createRouter();

  app.openAPIRegistry.registerComponent("securitySchemes", "bearerAuth", {
    type: "http",
    scheme: "bearer",
    bearerFormat: "JWT or mrd_ API key",
  });
  app.openAPIRegistry.registerComponent("securitySchemes", "cookieAuth", {
    type: "apiKey",
    in: "cookie",
    name: "meridian_access",
  });

  app.use("*", requestIdMiddleware);
  app.use("*", async (c, next) => {
    c.set("deps", deps);
    await next();
  });

  app.use(
    "/api/*",
    cors({
      origin: (origin) => {
        if (!origin) return undefined;
        if (deps.config.ALLOWED_ORIGINS.includes("*")) return origin;
        return deps.config.ALLOWED_ORIGINS.includes(origin) ? origin : undefined;
      },
      credentials: true,
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowHeaders: ["Content-Type", "Authorization", "X-Client-Type", "X-Request-Id"],
      exposeHeaders: ["X-Request-Id", "X-RateLimit-Limit", "X-RateLimit-Remaining"],
    }),
  );

  app.use(
    "/api/*",
    secureHeaders({
      crossOriginResourcePolicy: "cross-origin",
    }),
  );

  app.onError(errorHandler);
  app.notFound(notFoundHandler);

  app.route("/", createHealthRouter());
  app.route("/", createAuthRouter());
  app.route("/", createTripsRouter());
  app.route("/", createCollaboratorsRouter());
  app.route("/", createDaysRouter());
  app.route("/", createStopsRouter());
  app.route("/", createBookingsRouter());
  app.route("/", createExpensesRouter());
  app.route("/", createChecklistsRouter());
  app.route("/", createAttachmentsRouter());
  app.route("/", createSyncRouter());
  app.route("/", createGeoRouter());
  app.route("/", createIngestRouter());

  if (options?.extraRouters) {
    for (const extra of options.extraRouters) {
      app.route("/", extra);
    }
  }

  app.get(
    "/ws/trips/:tripId",
    wsTripAuthMiddleware,
    upgradeWebSocket((c) => {
      const tripId = c.req.param("tripId")!;
      const user = c.get("user")!;
      const deps = c.get("deps");
      const clientId = randomUUID();

      return {
        onOpen(_evt, ws) {
          deps.realtime.join(tripId, clientId, { id: user.id, name: user.name }, ws);
        },
        onMessage(evt, ws) {
          if (typeof evt.data !== "string") return;
          try {
            const parsed = JSON.parse(evt.data) as { type?: string };
            if (parsed?.type === "ping") {
              ws.send(
                JSON.stringify({
                  type: "pong",
                  tripId,
                  timestamp: new Date().toISOString(),
                }),
              );
            }
          } catch {
            // Ignore malformed client frames.
          }
        },
        onClose() {
          deps.realtime.leave(tripId, clientId);
        },
        onError() {
          deps.realtime.leave(tripId, clientId);
        },
      };
    }),
  );

  app.doc31("/openapi.json", OPENAPI_DOC_CONFIG);

  app.get(
    "/docs",
    Scalar({
      url: "/openapi.json",
      pageTitle: "Meridian API Reference",
    }),
  );

  const webDistDir = deps.config.WEB_DIST_DIR;
  const webIndexFile = webDistDir ? resolve(webDistDir, "index.html") : null;
  if (webDistDir && webIndexFile && existsSync(webIndexFile)) {
    app.get("*", async (c, next) => {
      const reqPath = c.req.path;
      if (
        reqPath === "/health" ||
        reqPath === "/docs" ||
        reqPath === "/openapi.json" ||
        reqPath.startsWith("/api/") ||
        reqPath.startsWith("/ws/")
      ) {
        return next();
      }

      const trimmed = reqPath.replace(/^\/+/, "");
      if (trimmed && !trimmed.includes("\0") && !trimmed.includes("..")) {
        const candidate = resolve(webDistDir, trimmed);
        const rel = relative(webDistDir, candidate);
        if (rel && !rel.startsWith("..") && existsSync(candidate) && statSync(candidate).isFile()) {
          const headers: Record<string, string> = {};
          if (reqPath.startsWith("/assets/")) {
            headers["Cache-Control"] = "public, max-age=31536000, immutable";
          }
          return new Response(Bun.file(candidate), { headers });
        }
      }

      if (reqPath.startsWith("/assets/")) {
        return next();
      }

      return new Response(Bun.file(webIndexFile), {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-cache",
        },
      });
    });
  }

  return app;
}
