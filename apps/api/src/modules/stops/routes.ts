import { randomUUID } from "node:crypto";
import { createRoute } from "@hono/zod-openapi";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { stops, tripDays } from "../../db/schema";
import { badRequest, notFound } from "../../lib/errors";
import { type AppDeps, authSecurity, createRouter, defaultErrorResponses } from "../../lib/openapi";
import { requireAuth, requireTripRole } from "../../middleware/auth";
import {
  CreateStopBodySchema,
  ListStopsQuerySchema,
  ReorderStopsBodySchema,
  StopIdParamSchema,
  StopListResponseSchema,
  StopOkResponseSchema,
  StopResponseSchema,
  TripIdParamSchema,
  UpdateStopBodySchema,
} from "./schemas";

function serializeStop(row: typeof stops.$inferSelect) {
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

async function assertDayBelongsToTrip(
  runner: Pick<AppDeps["db"], "select">,
  tripId: string,
  dayId: string,
): Promise<void> {
  const rows = await runner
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

const listStopsRoute = createRoute({
  method: "get",
  path: "/api/v1/trips/{tripId}/stops",
  tags: ["Stops"],
  summary: "List active stops in a trip with optional filters",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("viewer")],
  request: {
    params: TripIdParamSchema,
    query: ListStopsQuerySchema,
  },
  responses: {
    200: {
      description: "Trip stops",
      content: { "application/json": { schema: StopListResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const createStopRoute = createRoute({
  method: "post",
  path: "/api/v1/trips/{tripId}/stops",
  tags: ["Stops"],
  summary: "Create a stop in a day or the Unscheduled Inbox",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("editor")],
  request: {
    params: TripIdParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: CreateStopBodySchema } },
    },
  },
  responses: {
    201: {
      description: "Stop created",
      content: { "application/json": { schema: StopResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const reorderStopsRoute = createRoute({
  method: "post",
  path: "/api/v1/trips/{tripId}/stops/reorder",
  tags: ["Stops"],
  summary: "Atomically move and reorder stops within a day or the Unscheduled Inbox",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("editor")],
  request: {
    params: TripIdParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: ReorderStopsBodySchema } },
    },
  },
  responses: {
    200: {
      description: "Reordered stops",
      content: { "application/json": { schema: StopListResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const getStopRoute = createRoute({
  method: "get",
  path: "/api/v1/trips/{tripId}/stops/{stopId}",
  tags: ["Stops"],
  summary: "Get a single stop",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("viewer")],
  request: {
    params: StopIdParamSchema,
  },
  responses: {
    200: {
      description: "Stop details",
      content: { "application/json": { schema: StopResponseSchema } },
    },
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const updateStopRoute = createRoute({
  method: "patch",
  path: "/api/v1/trips/{tripId}/stops/{stopId}",
  tags: ["Stops"],
  summary: "Update a stop or move it between days and the Unscheduled Inbox",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("editor")],
  request: {
    params: StopIdParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: UpdateStopBodySchema } },
    },
  },
  responses: {
    200: {
      description: "Updated stop",
      content: { "application/json": { schema: StopResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const deleteStopRoute = createRoute({
  method: "delete",
  path: "/api/v1/trips/{tripId}/stops/{stopId}",
  tags: ["Stops"],
  summary: "Soft-delete a stop",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("editor")],
  request: {
    params: StopIdParamSchema,
  },
  responses: {
    200: {
      description: "Stop deleted",
      content: { "application/json": { schema: StopOkResponseSchema } },
    },
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

export function createStopsRouter() {
  const router = createRouter();

  router.openapi(listStopsRoute, async (c) => {
    const deps = c.get("deps");
    const { tripId } = c.req.valid("param");
    const query = c.req.valid("query");

    const conditions = [eq(stops.tripId, tripId), isNull(stops.deletedAt)];
    if (query.dayId === "unscheduled") {
      conditions.push(isNull(stops.dayId));
    } else if (query.dayId !== undefined) {
      conditions.push(eq(stops.dayId, query.dayId));
    }

    if (query.category !== undefined) {
      conditions.push(eq(stops.category, query.category));
    }

    if (query.visited !== undefined) {
      conditions.push(eq(stops.visited, query.visited === "true"));
    }

    const rows = await deps.db
      .select()
      .from(stops)
      .where(and(...conditions))
      .orderBy(asc(stops.dayId), asc(stops.position), asc(stops.createdAt));

    return c.json({ stops: rows.map(serializeStop) }, 200);
  });

  router.openapi(createStopRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId } = c.req.valid("param");
    const body = c.req.valid("json");

    const targetDayId = body.dayId ?? null;

    const created = await deps.db.transaction(async (tx) => {
      if (targetDayId !== null) {
        await assertDayBelongsToTrip(tx, tripId, targetDayId);
      }

      const position = await getNextBucketPosition(tx, tripId, targetDayId);
      const now = new Date().toISOString();

      const [inserted] = await tx
        .insert(stops)
        .values({
          id: randomUUID(),
          tripId,
          dayId: targetDayId,
          position,
          name: body.name,
          category: body.category ?? "other",
          address: body.address ?? null,
          lat: body.lat ?? null,
          lng: body.lng ?? null,
          externalPlaceId: body.externalPlaceId ?? null,
          startTime: body.startTime ?? null,
          durationMinutes: body.durationMinutes ?? null,
          notes: body.notes ?? null,
          url: body.url ?? null,
          phone: body.phone ?? null,
          estimatedCostCents: body.estimatedCostCents ?? null,
          currency: body.currency ?? null,
          visited: body.visited ?? false,
          transportModeToNext: body.transportModeToNext ?? "none",
          createdById: user.id,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        })
        .returning();

      if (!inserted) {
        throw new Error("Failed to create stop");
      }
      return inserted;
    });

    const stop = serializeStop(created);
    deps.realtime.broadcast(tripId, {
      type: "stop.created",
      actorId: user.id,
      payload: { stop },
    });

    return c.json({ stop }, 201);
  });

  router.openapi(reorderStopsRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId } = c.req.valid("param");
    const body = c.req.valid("json");

    const uniqueIds = new Set(body.stopIds);
    if (uniqueIds.size !== body.stopIds.length) {
      throw badRequest("stopIds must not contain duplicates", undefined, "DUPLICATE_STOP_IDS");
    }

    const reorderedRows = await deps.db.transaction(async (tx) => {
      if (body.dayId !== null) {
        await assertDayBelongsToTrip(tx, tripId, body.dayId);
      }

      if (body.stopIds.length === 0) {
        return [] as (typeof stops.$inferSelect)[];
      }

      const existingStops = await tx
        .select({ id: stops.id })
        .from(stops)
        .where(
          and(eq(stops.tripId, tripId), inArray(stops.id, body.stopIds), isNull(stops.deletedAt)),
        );

      if (existingStops.length !== body.stopIds.length) {
        throw badRequest(
          "One or more stops do not belong to this trip",
          undefined,
          "INVALID_STOP_REFERENCE",
        );
      }

      const now = new Date().toISOString();
      for (let idx = 0; idx < body.stopIds.length; idx++) {
        const stopId = body.stopIds[idx]!;
        await tx
          .update(stops)
          .set({
            dayId: body.dayId,
            position: idx,
            updatedAt: now,
          })
          .where(and(eq(stops.id, stopId), eq(stops.tripId, tripId), isNull(stops.deletedAt)));
      }

      const updatedRows = await tx
        .select()
        .from(stops)
        .where(
          and(eq(stops.tripId, tripId), inArray(stops.id, body.stopIds), isNull(stops.deletedAt)),
        );

      const byId = new Map(updatedRows.map((row) => [row.id, row]));
      return body.stopIds
        .map((id) => byId.get(id))
        .filter((row): row is typeof stops.$inferSelect => row !== undefined);
    });

    const serializedStops = reorderedRows.map(serializeStop);
    deps.realtime.broadcast(tripId, {
      type: "stop.reordered",
      actorId: user.id,
      payload: {
        dayId: body.dayId,
        stopIds: body.stopIds,
        stops: serializedStops,
      },
    });

    return c.json({ stops: serializedStops }, 200);
  });

  router.openapi(getStopRoute, async (c) => {
    const deps = c.get("deps");
    const { tripId, stopId } = c.req.valid("param");

    const rows = await deps.db
      .select()
      .from(stops)
      .where(and(eq(stops.id, stopId), eq(stops.tripId, tripId), isNull(stops.deletedAt)))
      .limit(1);

    const row = rows[0];
    if (!row) {
      throw notFound("Stop not found");
    }

    return c.json({ stop: serializeStop(row) }, 200);
  });

  router.openapi(updateStopRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId, stopId } = c.req.valid("param");
    const body = c.req.valid("json");

    const updated = await deps.db.transaction(async (tx) => {
      const existingRows = await tx
        .select()
        .from(stops)
        .where(and(eq(stops.id, stopId), eq(stops.tripId, tripId), isNull(stops.deletedAt)))
        .limit(1);

      const existing = existingRows[0];
      if (!existing) {
        throw notFound("Stop not found");
      }

      if (body.dayId !== undefined && body.dayId !== null) {
        await assertDayBelongsToTrip(tx, tripId, body.dayId);
      }

      const now = new Date().toISOString();
      const updates: Partial<typeof stops.$inferInsert> = {
        updatedAt: now,
      };

      if (body.dayId !== undefined) {
        updates.dayId = body.dayId;
      }

      if (body.position !== undefined) {
        updates.position = body.position;
      } else if (body.dayId !== undefined && body.dayId !== existing.dayId) {
        updates.position = await getNextBucketPosition(tx, tripId, body.dayId);
      }

      if (body.name !== undefined) updates.name = body.name;
      if (body.category !== undefined) updates.category = body.category;
      if (body.address !== undefined) updates.address = body.address;
      if (body.lat !== undefined) updates.lat = body.lat;
      if (body.lng !== undefined) updates.lng = body.lng;
      if (body.externalPlaceId !== undefined) updates.externalPlaceId = body.externalPlaceId;
      if (body.startTime !== undefined) updates.startTime = body.startTime;
      if (body.durationMinutes !== undefined) updates.durationMinutes = body.durationMinutes;
      if (body.notes !== undefined) updates.notes = body.notes;
      if (body.url !== undefined) updates.url = body.url;
      if (body.phone !== undefined) updates.phone = body.phone;
      if (body.estimatedCostCents !== undefined) {
        updates.estimatedCostCents = body.estimatedCostCents;
      }
      if (body.currency !== undefined) updates.currency = body.currency;
      if (body.visited !== undefined) updates.visited = body.visited;
      if (body.transportModeToNext !== undefined) {
        updates.transportModeToNext = body.transportModeToNext;
      }

      const [row] = await tx
        .update(stops)
        .set(updates)
        .where(and(eq(stops.id, stopId), eq(stops.tripId, tripId), isNull(stops.deletedAt)))
        .returning();

      if (!row) {
        throw notFound("Stop not found");
      }
      return row;
    });

    const stop = serializeStop(updated);
    deps.realtime.broadcast(tripId, {
      type: "stop.updated",
      actorId: user.id,
      payload: { stop },
    });

    return c.json({ stop }, 200);
  });

  router.openapi(deleteStopRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId, stopId } = c.req.valid("param");

    const now = new Date().toISOString();
    const [deleted] = await deps.db
      .update(stops)
      .set({ deletedAt: now, updatedAt: now })
      .where(and(eq(stops.id, stopId), eq(stops.tripId, tripId), isNull(stops.deletedAt)))
      .returning({ id: stops.id });

    if (!deleted) {
      throw notFound("Stop not found");
    }

    deps.realtime.broadcast(tripId, {
      type: "stop.deleted",
      actorId: user.id,
      payload: { stopId },
    });

    return c.json({ ok: true as const }, 200);
  });

  return router;
}
