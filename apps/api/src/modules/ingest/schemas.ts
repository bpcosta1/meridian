import { z } from "@hono/zod-openapi";
import { BOOKING_TYPES, STOP_CATEGORIES } from "../../db/schema";

export const IngestTripParamSchema = z.object({
  tripId: z.string().uuid(),
});

export const IngestBodySchema = z
  .object({
    text: z.string().trim().min(1).max(20000),
    dayId: z.string().uuid().nullable().optional(),
    autoCommit: z.boolean().default(false),
  })
  .openapi("IngestBody");

export const DraftStopSchema = z
  .object({
    name: z.string().min(1).max(200),
    category: z.enum(STOP_CATEGORIES).default("other"),
    address: z.string().nullable().default(null),
    lat: z.number().min(-90).max(90).nullable().default(null),
    lng: z.number().min(-180).max(180).nullable().default(null),
    url: z.string().nullable().default(null),
    notes: z.string().nullable().default(null),
  })
  .openapi("DraftStop");

export const DraftBookingSchema = z
  .object({
    type: z.enum(BOOKING_TYPES).default("other"),
    title: z.string().min(1).max(200),
    provider: z.string().nullable().default(null),
    confirmationCode: z.string().nullable().default(null),
    startsAt: z.string().nullable().default(null),
    endsAt: z.string().nullable().default(null),
    priceCents: z.number().int().nonnegative().nullable().default(null),
    currency: z.string().nullable().default(null),
    locationName: z.string().nullable().default(null),
    notes: z.string().nullable().default(null),
  })
  .openapi("DraftBooking");

export const ExtractPayloadSchema = z.object({
  stops: z.array(DraftStopSchema),
  bookings: z.array(DraftBookingSchema),
});

export const IngestSourceSchema = z.enum(["heuristic", "llm"]).openapi("IngestSource");

export const IngestResponseSchema = z
  .object({
    source: IngestSourceSchema,
    committed: z.boolean(),
    stops: z.array(DraftStopSchema),
    bookings: z.array(DraftBookingSchema),
    createdStopIds: z.array(z.string().uuid()),
    createdBookingIds: z.array(z.string().uuid()),
  })
  .openapi("IngestResponse");

export type DraftStop = z.infer<typeof DraftStopSchema>;
export type DraftBooking = z.infer<typeof DraftBookingSchema>;
export type ExtractPayload = z.infer<typeof ExtractPayloadSchema>;
export type IngestSource = z.infer<typeof IngestSourceSchema>;
export type IngestResponse = z.infer<typeof IngestResponseSchema>;
