import { randomUUID } from "node:crypto";
import { createRoute } from "@hono/zod-openapi";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { stops, tripDays } from "../../db/schema";
import { badRequest, notFound } from "../../lib/errors";
import { authSecurity, createRouter, defaultErrorResponses } from "../../lib/openapi";
import { requireAuth, requireTripRole } from "../../middleware/auth";
import {
  CreateDayBodySchema,
  DayIdParamSchema,
  DayListResponseSchema,
  DayResponseSchema,
  DeleteDayResponseSchema,
  ReorderDaysBodySchema,
  TripIdParamSchema,
  UpdateDayBodySchema,
} from "./schemas";

function serializeDay(row: typeof tripDays.$inferSelect) {
  return {
    id: row.id,
    tripId: row.tripId,
    dayIndex: row.dayIndex,
    date: row.date,
    title: row.title,
    notes: row.notes,
    color: row.color,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const listDaysRoute = createRoute({
  method: "get",
  path: "/api/v1/trips/{tripId}/days",
  tags: ["Days"],
  summary: "List active days in a trip",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("viewer")],
  request: {
    params: TripIdParamSchema,
  },
  responses: {
    200: {
      description: "Trip days ordered by dayIndex",
      content: { "application/json": { schema: DayListResponseSchema } },
    },
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const createDayRoute = createRoute({
  method: "post",
  path: "/api/v1/trips/{tripId}/days",
  tags: ["Days"],
  summary: "Create a day bucket in a trip",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("editor")],
  request: {
    params: TripIdParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: CreateDayBodySchema } },
    },
  },
  responses: {
    201: {
      description: "Day created",
      content: { "application/json": { schema: DayResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const reorderDaysRoute = createRoute({
  method: "post",
  path: "/api/v1/trips/{tripId}/days/reorder",
  tags: ["Days"],
  summary: "Atomically reorder all active days in a trip",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("editor")],
  request: {
    params: TripIdParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: ReorderDaysBodySchema } },
    },
  },
  responses: {
    200: {
      description: "Reordered days",
      content: { "application/json": { schema: DayListResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const updateDayRoute = createRoute({
  method: "patch",
  path: "/api/v1/trips/{tripId}/days/{dayId}",
  tags: ["Days"],
  summary: "Update a trip day",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("editor")],
  request: {
    params: DayIdParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: UpdateDayBodySchema } },
    },
  },
  responses: {
    200: {
      description: "Updated day",
      content: { "application/json": { schema: DayResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const deleteDayRoute = createRoute({
  method: "delete",
  path: "/api/v1/trips/{tripId}/days/{dayId}",
  tags: ["Days"],
  summary: "Soft-delete a trip day and move its stops to the Unscheduled Inbox",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("editor")],
  request: {
    params: DayIdParamSchema,
  },
  responses: {
    200: {
      description: "Day deleted and stops moved to inbox",
      content: { "application/json": { schema: DeleteDayResponseSchema } },
    },
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

export function createDaysRouter() {
  const router = createRouter();

  router.openapi(listDaysRoute, async (c) => {
    const deps = c.get("deps");
    const { tripId } = c.req.valid("param");

    const rows = await deps.db
      .select()
      .from(tripDays)
      .where(and(eq(tripDays.tripId, tripId), isNull(tripDays.deletedAt)))
      .orderBy(asc(tripDays.dayIndex), asc(tripDays.createdAt));

    return c.json({ days: rows.map(serializeDay) }, 200);
  });

  router.openapi(createDayRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId } = c.req.valid("param");
    const body = c.req.valid("json");

    const created = await deps.db.transaction(async (tx) => {
      let dayIndex = body.dayIndex;
      if (dayIndex === undefined) {
        const maxRows = await tx
          .select({ dayIndex: tripDays.dayIndex })
          .from(tripDays)
          .where(and(eq(tripDays.tripId, tripId), isNull(tripDays.deletedAt)))
          .orderBy(desc(tripDays.dayIndex))
          .limit(1);
        dayIndex = maxRows[0] ? maxRows[0].dayIndex + 1 : 0;
      }

      const now = new Date().toISOString();
      const [inserted] = await tx
        .insert(tripDays)
        .values({
          id: randomUUID(),
          tripId,
          dayIndex,
          date: body.date ?? null,
          title: body.title ?? null,
          notes: body.notes ?? null,
          color: body.color ?? null,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        })
        .returning();

      if (!inserted) {
        throw new Error("Failed to create day");
      }
      return inserted;
    });

    const day = serializeDay(created);
    deps.realtime.broadcast(tripId, {
      type: "day.created",
      actorId: user.id,
      payload: { day },
    });

    return c.json({ day }, 201);
  });

  router.openapi(reorderDaysRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId } = c.req.valid("param");
    const body = c.req.valid("json");

    const uniqueIds = new Set(body.dayIds);
    if (uniqueIds.size !== body.dayIds.length) {
      throw badRequest("dayIds must not contain duplicates", undefined, "DUPLICATE_DAY_IDS");
    }

    const reorderedRows = await deps.db.transaction(async (tx) => {
      const activeDays = await tx
        .select({ id: tripDays.id })
        .from(tripDays)
        .where(and(eq(tripDays.tripId, tripId), isNull(tripDays.deletedAt)));

      if (
        activeDays.length !== body.dayIds.length ||
        activeDays.some((dayRow) => !uniqueIds.has(dayRow.id))
      ) {
        throw badRequest(
          "dayIds must match the exact set of active days for this trip",
          undefined,
          "INVALID_DAY_REORDER",
        );
      }

      const now = new Date().toISOString();
      for (let idx = 0; idx < body.dayIds.length; idx++) {
        const id = body.dayIds[idx]!;
        await tx
          .update(tripDays)
          .set({ dayIndex: idx, updatedAt: now })
          .where(and(eq(tripDays.id, id), eq(tripDays.tripId, tripId), isNull(tripDays.deletedAt)));
      }

      return tx
        .select()
        .from(tripDays)
        .where(and(eq(tripDays.tripId, tripId), isNull(tripDays.deletedAt)))
        .orderBy(asc(tripDays.dayIndex), asc(tripDays.createdAt));
    });

    const days = reorderedRows.map(serializeDay);
    deps.realtime.broadcast(tripId, {
      type: "day.reordered",
      actorId: user.id,
      payload: { dayIds: body.dayIds, days },
    });

    return c.json({ days }, 200);
  });

  router.openapi(updateDayRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId, dayId } = c.req.valid("param");
    const body = c.req.valid("json");

    const now = new Date().toISOString();
    const updates: Partial<typeof tripDays.$inferInsert> = {
      updatedAt: now,
    };
    if (body.date !== undefined) updates.date = body.date;
    if (body.title !== undefined) updates.title = body.title;
    if (body.notes !== undefined) updates.notes = body.notes;
    if (body.color !== undefined) updates.color = body.color;

    const [updated] = await deps.db
      .update(tripDays)
      .set(updates)
      .where(and(eq(tripDays.id, dayId), eq(tripDays.tripId, tripId), isNull(tripDays.deletedAt)))
      .returning();

    if (!updated) {
      throw notFound("Day not found");
    }

    const day = serializeDay(updated);
    deps.realtime.broadcast(tripId, {
      type: "day.updated",
      actorId: user.id,
      payload: { day },
    });

    return c.json({ day }, 200);
  });

  router.openapi(deleteDayRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId, dayId } = c.req.valid("param");

    const movedStopCount = await deps.db.transaction(async (tx) => {
      const existingRows = await tx
        .select({ id: tripDays.id })
        .from(tripDays)
        .where(and(eq(tripDays.id, dayId), eq(tripDays.tripId, tripId), isNull(tripDays.deletedAt)))
        .limit(1);

      if (!existingRows[0]) {
        throw notFound("Day not found");
      }

      const now = new Date().toISOString();

      const maxInboxRows = await tx
        .select({ position: stops.position })
        .from(stops)
        .where(and(eq(stops.tripId, tripId), isNull(stops.dayId), isNull(stops.deletedAt)))
        .orderBy(desc(stops.position))
        .limit(1);

      let nextInboxPosition = maxInboxRows[0] ? maxInboxRows[0].position + 1 : 0;

      const dayStops = await tx
        .select({ id: stops.id })
        .from(stops)
        .where(and(eq(stops.tripId, tripId), eq(stops.dayId, dayId), isNull(stops.deletedAt)))
        .orderBy(asc(stops.position), asc(stops.createdAt));

      for (const stopRow of dayStops) {
        await tx
          .update(stops)
          .set({
            dayId: null,
            position: nextInboxPosition,
            updatedAt: now,
          })
          .where(and(eq(stops.id, stopRow.id), eq(stops.tripId, tripId), isNull(stops.deletedAt)));
        nextInboxPosition += 1;
      }

      await tx
        .update(tripDays)
        .set({ deletedAt: now, updatedAt: now })
        .where(
          and(eq(tripDays.id, dayId), eq(tripDays.tripId, tripId), isNull(tripDays.deletedAt)),
        );

      const remainingDays = await tx
        .select({ id: tripDays.id, dayIndex: tripDays.dayIndex })
        .from(tripDays)
        .where(and(eq(tripDays.tripId, tripId), isNull(tripDays.deletedAt)))
        .orderBy(asc(tripDays.dayIndex), asc(tripDays.createdAt));

      for (let idx = 0; idx < remainingDays.length; idx++) {
        const remaining = remainingDays[idx]!;
        if (remaining.dayIndex !== idx) {
          await tx
            .update(tripDays)
            .set({ dayIndex: idx, updatedAt: now })
            .where(
              and(
                eq(tripDays.id, remaining.id),
                eq(tripDays.tripId, tripId),
                isNull(tripDays.deletedAt),
              ),
            );
        }
      }

      return dayStops.length;
    });

    deps.realtime.broadcast(tripId, {
      type: "day.deleted",
      actorId: user.id,
      payload: { dayId, movedStopCount },
    });

    return c.json({ ok: true as const, movedStopCount }, 200);
  });

  return router;
}
