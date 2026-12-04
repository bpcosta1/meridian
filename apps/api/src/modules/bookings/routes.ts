import { randomUUID } from "node:crypto";
import { createRoute } from "@hono/zod-openapi";
import { and, asc, eq, isNull } from "drizzle-orm";
import { bookings, stops, tripDays } from "../../db/schema";
import { decryptSecret, encryptSecret } from "../../lib/crypto";
import { badRequest, notFound } from "../../lib/errors";
import { type AppDeps, authSecurity, createRouter, defaultErrorResponses } from "../../lib/openapi";
import { requireAuth, requireTripRole } from "../../middleware/auth";
import {
  BookingIdParamSchema,
  BookingListResponseSchema,
  BookingOkResponseSchema,
  BookingResponseSchema,
  CreateBookingBodySchema,
  ListBookingsQuerySchema,
  TripIdParamSchema,
  UpdateBookingBodySchema,
} from "./schemas";

function parseMetadata(metadataJson: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(metadataJson);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Ignore malformed metadata and return an empty object.
  }
  return {};
}

function serializeBooking(row: typeof bookings.$inferSelect, encryptionKey: string) {
  let confirmationCode: string | null = null;
  if (row.confirmationCodeEncrypted) {
    confirmationCode = decryptSecret(row.confirmationCodeEncrypted, encryptionKey);
  }
  return {
    id: row.id,
    tripId: row.tripId,
    dayId: row.dayId,
    stopId: row.stopId,
    type: row.type,
    title: row.title,
    provider: row.provider,
    confirmationCode,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    timezone: row.timezone,
    locationName: row.locationName,
    lat: row.lat,
    lng: row.lng,
    priceCents: row.priceCents,
    currency: row.currency,
    notes: row.notes,
    metadata: parseMetadata(row.metadataJson),
    createdById: row.createdById,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function assertDayBelongsToTrip(deps: AppDeps, tripId: string, dayId: string): Promise<void> {
  const rows = await deps.db
    .select({ id: tripDays.id })
    .from(tripDays)
    .where(and(eq(tripDays.id, dayId), eq(tripDays.tripId, tripId), isNull(tripDays.deletedAt)))
    .limit(1);
  if (!rows[0]) {
    throw badRequest(
      "Referenced day does not belong to this trip",
      undefined,
      "INVALID_DAY_REFERENCE",
    );
  }
}

async function assertStopBelongsToTrip(
  deps: AppDeps,
  tripId: string,
  stopId: string,
): Promise<void> {
  const rows = await deps.db
    .select({ id: stops.id })
    .from(stops)
    .where(and(eq(stops.id, stopId), eq(stops.tripId, tripId), isNull(stops.deletedAt)))
    .limit(1);
  if (!rows[0]) {
    throw badRequest(
      "Referenced stop does not belong to this trip",
      undefined,
      "INVALID_STOP_REFERENCE",
    );
  }
}

const listBookingsRoute = createRoute({
  method: "get",
  path: "/api/v1/trips/{tripId}/bookings",
  tags: ["Bookings"],
  summary: "List trip bookings",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("viewer")],
  request: {
    params: TripIdParamSchema,
    query: ListBookingsQuerySchema,
  },
  responses: {
    200: {
      description: "Trip bookings",
      content: { "application/json": { schema: BookingListResponseSchema } },
    },
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const createBookingRoute = createRoute({
  method: "post",
  path: "/api/v1/trips/{tripId}/bookings",
  tags: ["Bookings"],
  summary: "Create an encrypted booking in the trip wallet",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("editor")],
  request: {
    params: TripIdParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: CreateBookingBodySchema } },
    },
  },
  responses: {
    201: {
      description: "Booking created",
      content: { "application/json": { schema: BookingResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const getBookingRoute = createRoute({
  method: "get",
  path: "/api/v1/trips/{tripId}/bookings/{bookingId}",
  tags: ["Bookings"],
  summary: "Get a single trip booking",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("viewer")],
  request: {
    params: BookingIdParamSchema,
  },
  responses: {
    200: {
      description: "Booking details",
      content: { "application/json": { schema: BookingResponseSchema } },
    },
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const updateBookingRoute = createRoute({
  method: "patch",
  path: "/api/v1/trips/{tripId}/bookings/{bookingId}",
  tags: ["Bookings"],
  summary: "Update a trip booking",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("editor")],
  request: {
    params: BookingIdParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: UpdateBookingBodySchema } },
    },
  },
  responses: {
    200: {
      description: "Updated booking",
      content: { "application/json": { schema: BookingResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const deleteBookingRoute = createRoute({
  method: "delete",
  path: "/api/v1/trips/{tripId}/bookings/{bookingId}",
  tags: ["Bookings"],
  summary: "Soft-delete a trip booking",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("editor")],
  request: {
    params: BookingIdParamSchema,
  },
  responses: {
    200: {
      description: "Booking deleted",
      content: { "application/json": { schema: BookingOkResponseSchema } },
    },
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

export function createBookingsRouter() {
  const router = createRouter();

  router.openapi(listBookingsRoute, async (c) => {
    const deps = c.get("deps");
    const { tripId } = c.req.valid("param");
    const query = c.req.valid("query");

    const conditions = [eq(bookings.tripId, tripId), isNull(bookings.deletedAt)];
    if (query.type) {
      conditions.push(eq(bookings.type, query.type));
    }
    if (query.dayId) {
      conditions.push(eq(bookings.dayId, query.dayId));
    }

    const rows = await deps.db
      .select()
      .from(bookings)
      .where(and(...conditions))
      .orderBy(asc(bookings.startsAt), asc(bookings.createdAt));

    return c.json(
      {
        bookings: rows.map((row) => serializeBooking(row, deps.config.ENCRYPTION_KEY)),
      },
      200,
    );
  });

  router.openapi(createBookingRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId } = c.req.valid("param");
    const body = c.req.valid("json");

    if (body.dayId) {
      await assertDayBelongsToTrip(deps, tripId, body.dayId);
    }
    if (body.stopId) {
      await assertStopBelongsToTrip(deps, tripId, body.stopId);
    }

    const now = new Date().toISOString();
    const id = randomUUID();
    const confirmationCodeEncrypted =
      body.confirmationCode !== undefined &&
      body.confirmationCode !== null &&
      body.confirmationCode !== ""
        ? encryptSecret(body.confirmationCode, deps.config.ENCRYPTION_KEY)
        : null;

    const insertRow: typeof bookings.$inferInsert = {
      id,
      tripId,
      dayId: body.dayId ?? null,
      stopId: body.stopId ?? null,
      type: body.type,
      title: body.title,
      provider: body.provider ?? null,
      confirmationCodeEncrypted,
      startsAt: body.startsAt ?? null,
      endsAt: body.endsAt ?? null,
      timezone: body.timezone ?? null,
      locationName: body.locationName ?? null,
      lat: body.lat ?? null,
      lng: body.lng ?? null,
      priceCents: body.priceCents ?? null,
      currency: body.currency ?? null,
      notes: body.notes ?? null,
      metadataJson: JSON.stringify(body.metadata ?? {}),
      createdById: user.id,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    const [created] = await deps.db.insert(bookings).values(insertRow).returning();
    if (!created) {
      throw new Error("Failed to create booking");
    }

    const booking = serializeBooking(created, deps.config.ENCRYPTION_KEY);
    deps.realtime.broadcast(tripId, {
      type: "booking.created",
      actorId: user.id,
      payload: { booking },
    });

    return c.json({ booking }, 201);
  });

  router.openapi(getBookingRoute, async (c) => {
    const deps = c.get("deps");
    const { tripId, bookingId } = c.req.valid("param");

    const rows = await deps.db
      .select()
      .from(bookings)
      .where(
        and(eq(bookings.id, bookingId), eq(bookings.tripId, tripId), isNull(bookings.deletedAt)),
      )
      .limit(1);

    const row = rows[0];
    if (!row) {
      throw notFound("Booking not found");
    }

    return c.json({ booking: serializeBooking(row, deps.config.ENCRYPTION_KEY) }, 200);
  });

  router.openapi(updateBookingRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId, bookingId } = c.req.valid("param");
    const body = c.req.valid("json");

    const existingRows = await deps.db
      .select()
      .from(bookings)
      .where(
        and(eq(bookings.id, bookingId), eq(bookings.tripId, tripId), isNull(bookings.deletedAt)),
      )
      .limit(1);

    const existing = existingRows[0];
    if (!existing) {
      throw notFound("Booking not found");
    }

    if (body.dayId !== undefined && body.dayId !== null) {
      await assertDayBelongsToTrip(deps, tripId, body.dayId);
    }
    if (body.stopId !== undefined && body.stopId !== null) {
      await assertStopBelongsToTrip(deps, tripId, body.stopId);
    }

    const now = new Date().toISOString();
    const updates: Partial<typeof bookings.$inferInsert> = {
      updatedAt: now,
    };

    if (body.dayId !== undefined) updates.dayId = body.dayId;
    if (body.stopId !== undefined) updates.stopId = body.stopId;
    if (body.type !== undefined) updates.type = body.type;
    if (body.title !== undefined) updates.title = body.title;
    if (body.provider !== undefined) updates.provider = body.provider;
    if (body.confirmationCode !== undefined) {
      updates.confirmationCodeEncrypted =
        body.confirmationCode !== null && body.confirmationCode !== ""
          ? encryptSecret(body.confirmationCode, deps.config.ENCRYPTION_KEY)
          : null;
    }
    if (body.startsAt !== undefined) updates.startsAt = body.startsAt;
    if (body.endsAt !== undefined) updates.endsAt = body.endsAt;
    if (body.timezone !== undefined) updates.timezone = body.timezone;
    if (body.locationName !== undefined) updates.locationName = body.locationName;
    if (body.lat !== undefined) updates.lat = body.lat;
    if (body.lng !== undefined) updates.lng = body.lng;
    if (body.priceCents !== undefined) updates.priceCents = body.priceCents;
    if (body.currency !== undefined) updates.currency = body.currency;
    if (body.notes !== undefined) updates.notes = body.notes;
    if (body.metadata !== undefined) updates.metadataJson = JSON.stringify(body.metadata);

    const [updated] = await deps.db
      .update(bookings)
      .set(updates)
      .where(
        and(eq(bookings.id, bookingId), eq(bookings.tripId, tripId), isNull(bookings.deletedAt)),
      )
      .returning();

    if (!updated) {
      throw notFound("Booking not found");
    }

    const booking = serializeBooking(updated, deps.config.ENCRYPTION_KEY);
    deps.realtime.broadcast(tripId, {
      type: "booking.updated",
      actorId: user.id,
      payload: { booking },
    });

    return c.json({ booking }, 200);
  });

  router.openapi(deleteBookingRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId, bookingId } = c.req.valid("param");

    const now = new Date().toISOString();
    const [deleted] = await deps.db
      .update(bookings)
      .set({ deletedAt: now, updatedAt: now })
      .where(
        and(eq(bookings.id, bookingId), eq(bookings.tripId, tripId), isNull(bookings.deletedAt)),
      )
      .returning({ id: bookings.id });

    if (!deleted) {
      throw notFound("Booking not found");
    }

    deps.realtime.broadcast(tripId, {
      type: "booking.deleted",
      actorId: user.id,
      payload: { bookingId },
    });

    return c.json({ ok: true as const }, 200);
  });

  return router;
}
