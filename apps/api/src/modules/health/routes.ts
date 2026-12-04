import { createRoute } from "@hono/zod-openapi";
import { inArray, sql } from "drizzle-orm";
import type { AppConfig } from "../../config/env";
import type { AppDatabase } from "../../db/client";
import { instanceSettings } from "../../db/schema";
import { authSecurity, createRouter, defaultErrorResponses } from "../../lib/openapi";
import { requireAdmin, requireAuth } from "../../middleware/auth";
import {
  AdminSettingsSchema,
  HealthResponseSchema,
  MetaResponseSchema,
  UpdateAdminSettingsSchema,
} from "./schemas";

const APP_VERSION = "0.1.0";

export async function getEffectiveInstanceSettings(
  db: AppDatabase,
  config: AppConfig,
): Promise<{ instanceName: string; registrationEnabled: boolean }> {
  const rows = await db
    .select()
    .from(instanceSettings)
    .where(inArray(instanceSettings.key, ["instance_name", "registration_enabled"]));

  const map = new Map(rows.map((r) => [r.key, r.value]));
  const instanceName = map.get("instance_name") || "Meridian";
  const regOverride = map.get("registration_enabled");
  const registrationEnabled =
    regOverride !== undefined ? regOverride === "true" : config.ALLOW_REGISTRATION;

  return { instanceName, registrationEnabled };
}

const healthRoute = createRoute({
  method: "get",
  path: "/health",
  tags: ["System"],
  summary: "Liveness and database health check",
  responses: {
    200: {
      description: "Service is healthy",
      content: { "application/json": { schema: HealthResponseSchema } },
    },
  },
});

const metaRoute = createRoute({
  method: "get",
  path: "/api/v1/meta",
  tags: ["System"],
  summary: "Instance metadata and enabled capabilities",
  responses: {
    200: {
      description: "Public instance configuration",
      content: { "application/json": { schema: MetaResponseSchema } },
    },
  },
});

const getAdminSettingsRoute = createRoute({
  method: "get",
  path: "/api/v1/admin/settings",
  tags: ["Admin"],
  summary: "Read instance administration settings",
  security: authSecurity,
  middleware: [requireAuth, requireAdmin],
  responses: {
    200: {
      description: "Current instance settings",
      content: { "application/json": { schema: AdminSettingsSchema } },
    },
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
  },
});

const updateAdminSettingsRoute = createRoute({
  method: "patch",
  path: "/api/v1/admin/settings",
  tags: ["Admin"],
  summary: "Update instance administration settings",
  security: authSecurity,
  middleware: [requireAuth, requireAdmin],
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: UpdateAdminSettingsSchema } },
    },
  },
  responses: {
    200: {
      description: "Updated instance settings",
      content: { "application/json": { schema: AdminSettingsSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
  },
});

export function createHealthRouter() {
  const router = createRouter();

  router.openapi(healthRoute, async (c) => {
    const { db } = c.get("deps");
    await db.get(sql`SELECT 1`);
    return c.json(
      {
        status: "ok" as const,
        version: APP_VERSION,
        timestamp: new Date().toISOString(),
      },
      200,
    );
  });

  router.openapi(metaRoute, async (c) => {
    const { db, config } = c.get("deps");
    const settings = await getEffectiveInstanceSettings(db, config);
    return c.json(
      {
        name: "Meridian" as const,
        instanceName: settings.instanceName,
        version: APP_VERSION,
        deploymentMode: config.DEPLOYMENT_MODE,
        features: {
          registrationEnabled: settings.registrationEnabled,
          realtimeEnabled: true,
          aiIngestEnabled: Boolean(config.LLM_API_KEY || config.LLM_API_URL),
          storageDriver: config.STORAGE_DRIVER,
          publicSharingEnabled: true,
        },
      },
      200,
    );
  });

  router.openapi(getAdminSettingsRoute, async (c) => {
    const { db, config } = c.get("deps");
    const settings = await getEffectiveInstanceSettings(db, config);
    return c.json(
      {
        instanceName: settings.instanceName,
        registrationEnabled: settings.registrationEnabled,
        deploymentMode: config.DEPLOYMENT_MODE,
      },
      200,
    );
  });

  router.openapi(updateAdminSettingsRoute, async (c) => {
    const { db, config } = c.get("deps");
    const body = c.req.valid("json");
    const now = new Date().toISOString();

    if (body.instanceName !== undefined) {
      await db
        .insert(instanceSettings)
        .values({
          key: "instance_name",
          value: body.instanceName,
          encrypted: false,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: instanceSettings.key,
          set: { value: body.instanceName, updatedAt: now },
        });
    }

    if (body.registrationEnabled !== undefined) {
      await db
        .insert(instanceSettings)
        .values({
          key: "registration_enabled",
          value: String(body.registrationEnabled),
          encrypted: false,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: instanceSettings.key,
          set: { value: String(body.registrationEnabled), updatedAt: now },
        });
    }

    const updated = await getEffectiveInstanceSettings(db, config);
    return c.json(
      {
        instanceName: updated.instanceName,
        registrationEnabled: updated.registrationEnabled,
        deploymentMode: config.DEPLOYMENT_MODE,
      },
      200,
    );
  });

  return router;
}
