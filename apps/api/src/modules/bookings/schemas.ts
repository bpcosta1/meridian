import { z } from "@hono/zod-openapi";
import { BOOKING_TYPES } from "../../db/schema";

export const TripIdParamSchema = z.object({
  tripId: z.string().uuid(),
});

export const BookingIdParamSchema = z.object({
  tripId: z.string().uuid(),
  bookingId: z.string().uuid(),
});

export const ListBookingsQuerySchema = z.object({
  type: z.enum(BOOKING_TYPES).optional(),
  dayId: z.string().uuid().optional(),
});

export const BookingSchema = z
  .object({
    id: z.string().uuid(),
    tripId: z.string().uuid(),
    dayId: z.string().uuid().nullable(),
    stopId: z.string().uuid().nullable(),
    type: z.enum(BOOKING_TYPES),
    title: z.string(),
    provider: z.string().nullable(),
    confirmationCode: z.string().nullable(),
    startsAt: z.string().nullable(),
    endsAt: z.string().nullable(),
    timezone: z.string().nullable(),
    locationName: z.string().nullable(),
    lat: z.number().nullable(),
    lng: z.number().nullable(),
    priceCents: z.number().int().nullable(),
    currency: z.string().nullable(),
    notes: z.string().nullable(),
    metadata: z.record(z.string(), z.unknown()),
    createdById: z.string().uuid().nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .openapi("Booking");

export const CreateBookingBodySchema = z
  .object({
    dayId: z.string().uuid().nullable().optional(),
    stopId: z.string().uuid().nullable().optional(),
    type: z.enum(BOOKING_TYPES).default("other"),
    title: z.string().trim().min(1).max(200),
    provider: z.string().trim().max(160).nullable().optional(),
    confirmationCode: z.string().trim().max(255).nullable().optional(),
    startsAt: z.string().trim().max(64).nullable().optional(),
    endsAt: z.string().trim().max(64).nullable().optional(),
    timezone: z.string().trim().max(64).nullable().optional(),
    locationName: z.string().trim().max(200).nullable().optional(),
    lat: z.number().min(-90).max(90).nullable().optional(),
    lng: z.number().min(-180).max(180).nullable().optional(),
    priceCents: z.number().int().min(0).nullable().optional(),
    currency: z.string().trim().length(3).toUpperCase().nullable().optional(),
    notes: z.string().max(4000).nullable().optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
  })
  .openapi("CreateBookingBody");

export const UpdateBookingBodySchema = z
  .object({
    dayId: z.string().uuid().nullable().optional(),
    stopId: z.string().uuid().nullable().optional(),
    type: z.enum(BOOKING_TYPES).optional(),
    title: z.string().trim().min(1).max(200).optional(),
    provider: z.string().trim().max(160).nullable().optional(),
    confirmationCode: z.string().trim().max(255).nullable().optional(),
    startsAt: z.string().trim().max(64).nullable().optional(),
    endsAt: z.string().trim().max(64).nullable().optional(),
    timezone: z.string().trim().max(64).nullable().optional(),
    locationName: z.string().trim().max(200).nullable().optional(),
    lat: z.number().min(-90).max(90).nullable().optional(),
    lng: z.number().min(-180).max(180).nullable().optional(),
    priceCents: z.number().int().min(0).nullable().optional(),
    currency: z.string().trim().length(3).toUpperCase().nullable().optional(),
    notes: z.string().max(4000).nullable().optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
  })
  .openapi("UpdateBookingBody");

export const BookingResponseSchema = z
  .object({
    booking: BookingSchema,
  })
  .openapi("BookingResponse");

export const BookingListResponseSchema = z
  .object({
    bookings: z.array(BookingSchema),
  })
  .openapi("BookingListResponse");

export const BookingOkResponseSchema = z
  .object({
    ok: z.literal(true),
  })
  .openapi("BookingOkResponse");
