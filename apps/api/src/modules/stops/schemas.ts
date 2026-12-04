import { z } from "@hono/zod-openapi";
import { STOP_CATEGORIES, TRANSPORT_MODES } from "../../db/schema";

export const TripIdParamSchema = z.object({
  tripId: z.string().uuid(),
});

export const StopIdParamSchema = z.object({
  tripId: z.string().uuid(),
  stopId: z.string().uuid(),
});

export const ListStopsQuerySchema = z.object({
  dayId: z.union([z.literal("unscheduled"), z.string().uuid()]).optional(),
  category: z.enum(STOP_CATEGORIES).optional(),
  visited: z.enum(["true", "false"]).optional(),
});

export const StopSchema = z
  .object({
    id: z.string().uuid(),
    tripId: z.string().uuid(),
    dayId: z.string().uuid().nullable(),
    position: z.number().int().min(0),
    name: z.string(),
    category: z.enum(STOP_CATEGORIES),
    address: z.string().nullable(),
    lat: z.number().nullable(),
    lng: z.number().nullable(),
    externalPlaceId: z.string().nullable(),
    startTime: z.string().nullable(),
    durationMinutes: z.number().int().nullable(),
    notes: z.string().nullable(),
    url: z.string().nullable(),
    phone: z.string().nullable(),
    estimatedCostCents: z.number().int().nullable(),
    currency: z.string().nullable(),
    visited: z.boolean(),
    transportModeToNext: z.enum(TRANSPORT_MODES),
    createdById: z.string().uuid().nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .openapi("Stop");

export const CreateStopBodySchema = z
  .object({
    dayId: z.string().uuid().nullable().optional(),
    name: z.string().trim().min(1).max(200),
    category: z.enum(STOP_CATEGORIES).optional(),
    address: z.string().trim().max(500).nullable().optional(),
    lat: z.number().min(-90).max(90).nullable().optional(),
    lng: z.number().min(-180).max(180).nullable().optional(),
    externalPlaceId: z.string().trim().max(255).nullable().optional(),
    startTime: z.string().trim().max(32).nullable().optional(),
    durationMinutes: z.number().int().min(0).max(10080).nullable().optional(),
    notes: z.string().max(4000).nullable().optional(),
    url: z.string().trim().url().max(2000).nullable().optional(),
    phone: z.string().trim().max(64).nullable().optional(),
    estimatedCostCents: z.number().int().min(0).nullable().optional(),
    currency: z.string().trim().length(3).toUpperCase().nullable().optional(),
    visited: z.boolean().optional(),
    transportModeToNext: z.enum(TRANSPORT_MODES).optional(),
  })
  .openapi("CreateStopBody");

export const UpdateStopBodySchema = z
  .object({
    dayId: z.string().uuid().nullable().optional(),
    position: z.number().int().min(0).optional(),
    name: z.string().trim().min(1).max(200).optional(),
    category: z.enum(STOP_CATEGORIES).optional(),
    address: z.string().trim().max(500).nullable().optional(),
    lat: z.number().min(-90).max(90).nullable().optional(),
    lng: z.number().min(-180).max(180).nullable().optional(),
    externalPlaceId: z.string().trim().max(255).nullable().optional(),
    startTime: z.string().trim().max(32).nullable().optional(),
    durationMinutes: z.number().int().min(0).max(10080).nullable().optional(),
    notes: z.string().max(4000).nullable().optional(),
    url: z.string().trim().url().max(2000).nullable().optional(),
    phone: z.string().trim().max(64).nullable().optional(),
    estimatedCostCents: z.number().int().min(0).nullable().optional(),
    currency: z.string().trim().length(3).toUpperCase().nullable().optional(),
    visited: z.boolean().optional(),
    transportModeToNext: z.enum(TRANSPORT_MODES).optional(),
  })
  .openapi("UpdateStopBody");

export const ReorderStopsBodySchema = z
  .object({
    dayId: z.string().uuid().nullable(),
    stopIds: z.array(z.string().uuid()),
  })
  .openapi("ReorderStopsBody");

export const StopResponseSchema = z
  .object({
    stop: StopSchema,
  })
  .openapi("StopResponse");

export const StopListResponseSchema = z
  .object({
    stops: z.array(StopSchema),
  })
  .openapi("StopListResponse");

export const StopOkResponseSchema = z
  .object({
    ok: z.literal(true),
  })
  .openapi("StopOkResponse");
