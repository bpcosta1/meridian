import { randomUUID } from "node:crypto";
import { createRoute } from "@hono/zod-openapi";
import { and, desc, eq, isNull } from "drizzle-orm";
import { bookings, stops, tripDays } from "../../db/schema";
import { encryptSecret } from "../../lib/crypto";
import { notFound } from "../../lib/errors";
import { type AppDeps, authSecurity, createRouter, defaultErrorResponses } from "../../lib/openapi";
import { requireAuth, requireTripRole } from "../../middleware/auth";
import { extractContent } from "./llm";
import { IngestBodySchema, IngestResponseSchema, IngestTripParamSchema } from "./schemas";

async function getNextBucketPosition(
  runner: Pick<AppDeps["db"], "select">,
  tripId: string,
  dayId: string | null,
): Promise<number> {
  const rows = await runner
    .select({ position: stops.position })
    .from(stops)
    .where(
      and(
        eq(stops.tripId, tripId),
        dayId === null ? isNull(stops.dayId) : eq(stops.dayId, dayId),
        isNull(stops.deletedAt),
      ),
    )
    .orderBy(desc(stops.position))
    .limit(1);

  return rows[0] ? rows[0].position + 1 : 0;
}

function serializeStopForRealtime(row: typeof stops.$inferSelect) {
  return {
    id: row.id,
    tripId: row.tripId,
    dayId: row.dayId,
    position: row.position,
    name: row.name,
    category: row.category,
    address: row.address,
    lat: row.lat,
    lng: row.lng,
    externalPlaceId: row.externalPlaceId,
    startTime: row.startTime,
    durationMinutes: row.durationMinutes,
    notes: row.notes,
    url: row.url,
    phone: row.phone,
    estimatedCostCents: row.estimatedCostCents,
    currency: row.currency,
    visited: row.visited,
    transportModeToNext: row.transportModeToNext,
    createdById: row.createdById,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function serializeBookingForRealtime(row: typeof bookings.$inferSelect) {
  return {
    id: row.id,
    tripId: row.tripId,
    dayId: row.dayId,
    stopId: row.stopId,
    type: row.type,
    title: row.title,
    provider: row.provider,
    confirmationCode: null,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    timezone: row.timezone,
    locationName: row.locationName,
    lat: row.lat,
    lng: row.lng,
    priceCents: row.priceCents,
    currency: row.currency,
    notes: row.notes,
    metadata: {},
    createdById: row.createdById,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const ingestTripTextRoute = createRoute({
  method: "post",
  path: "/api/v1/trips/{tripId}/ingest",
  tags: ["Ingest"],
  summary: "Extract draft stops and bookings from pasted notes, links, or confirmations",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("editor")],
  request: {
    params: IngestTripParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: IngestBodySchema } },
    },
  },
  responses: {
    200: {
      description: "Extracted stops and bookings (and created IDs when autoCommit is true)",
      content: { "application/json": { schema: IngestResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

export function createIngestRouter() {
  const router = createRouter();

  router.openapi(ingestTripTextRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId } = c.req.valid("param");
    const body = c.req.valid("json");
    const targetDayId = body.dayId ?? null;

    if (targetDayId !== null) {
      const dayRows = await deps.db
        .select({ id: tripDays.id })
        .from(tripDays)
        .where(
          and(
            eq(tripDays.id, targetDayId),
            eq(tripDays.tripId, tripId),
            isNull(tripDays.deletedAt),
          ),
        )
        .limit(1);

      if (!dayRows[0]) {
        throw notFound("Day not found");
      }
    }

    const extracted = await extractContent(deps, body.text);
    const createdStops: (typeof stops.$inferSelect)[] = [];
    const createdBookings: (typeof bookings.$inferSelect)[] = [];

    if (body.autoCommit && (extracted.stops.length > 0 || extracted.bookings.length > 0)) {
      const now = new Date().toISOString();

      await deps.db.transaction(async (tx) => {
        let nextPosition = await getNextBucketPosition(tx, tripId, targetDayId);

        for (const draftStop of extracted.stops) {
          const [insertedStop] = await tx
            .insert(stops)
            .values({
              id: randomUUID(),
              tripId,
              dayId: targetDayId,
              position: nextPosition++,
              name: draftStop.name,
              category: draftStop.category,
              address: draftStop.address,
              lat: draftStop.lat,
              lng: draftStop.lng,
              externalPlaceId: null,
              startTime: null,
              durationMinutes: null,
              notes: draftStop.notes,
              url: draftStop.url,
              phone: null,
              estimatedCostCents: null,
              currency: null,
              visited: false,
              transportModeToNext: "none",
              createdById: user.id,
              createdAt: now,
              updatedAt: now,
              deletedAt: null,
            })
            .returning();

          if (insertedStop) {
            createdStops.push(insertedStop);
          }
        }

        for (const draftBooking of extracted.bookings) {
          const confirmationCodeEncrypted = draftBooking.confirmationCode
            ? encryptSecret(draftBooking.confirmationCode, deps.config.ENCRYPTION_KEY)
            : null;

          const [insertedBooking] = await tx
            .insert(bookings)
            .values({
              id: randomUUID(),
              tripId,
              dayId: targetDayId,
              stopId: null,
              type: draftBooking.type,
              title: draftBooking.title,
              provider: draftBooking.provider,
              confirmationCodeEncrypted,
              startsAt: draftBooking.startsAt,
              endsAt: draftBooking.endsAt,
              timezone: null,
              locationName: draftBooking.locationName,
              lat: null,
              lng: null,
              priceCents: draftBooking.priceCents,
              currency: draftBooking.currency,
              notes: draftBooking.notes,
              metadataJson: "{}",
              createdById: user.id,
              createdAt: now,
              updatedAt: now,
              deletedAt: null,
            })
            .returning();

          if (insertedBooking) {
            createdBookings.push(insertedBooking);
          }
        }
      });

      for (const createdStop of createdStops) {
        deps.realtime.broadcast(tripId, {
          type: "stop.created",
          actorId: user.id,
          payload: { stop: serializeStopForRealtime(createdStop) },
        });
      }

      for (const createdBooking of createdBookings) {
        deps.realtime.broadcast(tripId, {
          type: "booking.created",
          actorId: user.id,
          payload: { booking: serializeBookingForRealtime(createdBooking) },
        });
      }
    }

    return c.json(
      {
        source: extracted.source,
        committed: body.autoCommit,
        stops: extracted.stops,
        bookings: extracted.bookings,
        createdStopIds: createdStops.map((row) => row.id),
        createdBookingIds: createdBookings.map((row) => row.id),
      },
      200,
    );
  });

  return router;
}
