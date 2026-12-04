import { z } from "@hono/zod-openapi";

export const HealthResponseSchema = z
  .object({
    status: z.literal("ok"),
    version: z.string(),
    timestamp: z.string(),
  })
  .openapi("HealthResponse");

export const MetaResponseSchema = z
  .object({
    name: z.literal("Meridian"),
    instanceName: z.string(),
    version: z.string(),
    deploymentMode: z.enum(["self-hosted", "hosted"]),
    features: z.object({
      registrationEnabled: z.boolean(),
      realtimeEnabled: z.boolean(),
      aiIngestEnabled: z.boolean(),
      storageDriver: z.enum(["local", "s3"]),
      publicSharingEnabled: z.boolean(),
    }),
  })
  .openapi("MetaResponse");

export const AdminSettingsSchema = z
  .object({
    instanceName: z.string(),
    registrationEnabled: z.boolean(),
    deploymentMode: z.enum(["self-hosted", "hosted"]),
  })
  .openapi("AdminSettings");

export const UpdateAdminSettingsSchema = z
  .object({
    instanceName: z.string().trim().min(1).max(80).optional(),
    registrationEnabled: z.boolean().optional(),
  })
  .openapi("UpdateAdminSettings");
