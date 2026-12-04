import { createRoute } from "@hono/zod-openapi";
import { and, asc, eq, gte, inArray, isNotNull, isNull, or } from "drizzle-orm";
import {
  attachments,
  bookings,
  checklistItems,
  checklists,
  expenseSplits,
  expenses,
  stops,
  tripDays,
  tripMembers,
  trips,
  users,
} from "../../db/schema";
import { decryptSecret } from "../../lib/crypto";
import { badRequest, notFound } from "../../lib/errors";
import { authSecurity, createRouter, defaultErrorResponses } from "../../lib/openapi";
import { requireAuth, requireTripRole } from "../../middleware/auth";
import { SyncQuerySchema, SyncTripIdParamSchema, TripSyncResponseSchema } from "./schemas";

function parseSinceTimestamp(raw: string): string {
  const trimmed = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/.test(trimmed)) {
    throw badRequest("Invalid 'since' ISO-8601 timestamp", undefined, "INVALID_SINCE_TIMESTAMP");
  }
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) {
    throw badRequest("Invalid 'since' ISO-8601 timestamp", undefined, "INVALID_SINCE_TIMESTAMP");
  }
  return new Date(ms).toISOString();
}

function parseMetadata(metadataJson: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(metadataJson);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Ignore malformed metadata JSON and return an empty object.
  }
  return {};
}

const syncTripRoute = createRoute({
  method: "get",
  path: "/api/v1/trips/{tripId}/sync",
  tags: ["Sync"],
  summary: "Fetch full or incremental delta state for offline sync",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("viewer")],
  request: {
    params: SyncTripIdParamSchema,
    query: SyncQuerySchema,
  },
  responses: {
    200: {
      description: "Full or incremental trip sync snapshot",
      content: { "application/json": { schema: TripSyncResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

export function createSyncRouter() {
  const router = createRouter();

  router.openapi(syncTripRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId } = c.req.valid("param");
    const { since } = c.req.valid("query");

    const serverTime = new Date().toISOString();
    const sinceIso = since !== undefined ? parseSinceTimestamp(since) : null;
    const isFullSync = sinceIso === null;

    const tripRows = await deps.db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
    const trip = tripRows[0];
    if (!trip) {
      throw notFound("Trip not found");
    }

    const checklistVisibilityFilter = or(
      eq(checklists.isPersonal, false),
      eq(checklists.ownerId, user.id),
    );

    const [
      members,
      dayRows,
      stopRows,
      bookingRows,
      expenseRows,
      checklistRows,
      checklistItemRows,
      attachmentRows,
    ] = await Promise.all([
      deps.db
        .select({
          id: tripMembers.id,
          tripId: tripMembers.tripId,
          userId: tripMembers.userId,
          role: tripMembers.role,
          joinedAt: tripMembers.joinedAt,
          name: users.name,
          email: users.email,
          avatarUrl: users.avatarUrl,
        })
        .from(tripMembers)
        .innerJoin(users, eq(tripMembers.userId, users.id))
        .where(eq(tripMembers.tripId, tripId))
        .orderBy(asc(tripMembers.joinedAt)),

      deps.db
        .select()
        .from(tripDays)
        .where(
          sinceIso
            ? and(
                eq(tripDays.tripId, tripId),
                isNull(tripDays.deletedAt),
                gte(tripDays.updatedAt, sinceIso),
              )
            : and(eq(tripDays.tripId, tripId), isNull(tripDays.deletedAt)),
        )
        .orderBy(asc(tripDays.dayIndex)),

      deps.db
        .select()
        .from(stops)
        .where(
          sinceIso
            ? and(eq(stops.tripId, tripId), isNull(stops.deletedAt), gte(stops.updatedAt, sinceIso))
            : and(eq(stops.tripId, tripId), isNull(stops.deletedAt)),
        )
        .orderBy(asc(stops.position)),

      deps.db
        .select()
        .from(bookings)
        .where(
          sinceIso
            ? and(
                eq(bookings.tripId, tripId),
                isNull(bookings.deletedAt),
                gte(bookings.updatedAt, sinceIso),
              )
            : and(eq(bookings.tripId, tripId), isNull(bookings.deletedAt)),
        )
        .orderBy(asc(bookings.startsAt), asc(bookings.createdAt)),

      deps.db
        .select()
        .from(expenses)
        .where(
          sinceIso
            ? and(
                eq(expenses.tripId, tripId),
                isNull(expenses.deletedAt),
                gte(expenses.updatedAt, sinceIso),
              )
            : and(eq(expenses.tripId, tripId), isNull(expenses.deletedAt)),
        )
        .orderBy(asc(expenses.createdAt)),

      deps.db
        .select()
        .from(checklists)
        .where(
          sinceIso
            ? and(
                eq(checklists.tripId, tripId),
                isNull(checklists.deletedAt),
                checklistVisibilityFilter,
                gte(checklists.updatedAt, sinceIso),
              )
            : and(
                eq(checklists.tripId, tripId),
                isNull(checklists.deletedAt),
                checklistVisibilityFilter,
              ),
        )
        .orderBy(asc(checklists.position)),

      deps.db
        .select({
          id: checklistItems.id,
          checklistId: checklistItems.checklistId,
          tripId: checklistItems.tripId,
          label: checklistItems.label,
          checked: checklistItems.checked,
          assigneeUserId: checklistItems.assigneeUserId,
          position: checklistItems.position,
          createdAt: checklistItems.createdAt,
          updatedAt: checklistItems.updatedAt,
        })
        .from(checklistItems)
        .innerJoin(checklists, eq(checklistItems.checklistId, checklists.id))
        .where(
          sinceIso
            ? and(
                eq(checklistItems.tripId, tripId),
                eq(checklists.tripId, tripId),
                isNull(checklistItems.deletedAt),
                isNull(checklists.deletedAt),
                checklistVisibilityFilter,
                gte(checklistItems.updatedAt, sinceIso),
              )
            : and(
                eq(checklistItems.tripId, tripId),
                eq(checklists.tripId, tripId),
                isNull(checklistItems.deletedAt),
                isNull(checklists.deletedAt),
                checklistVisibilityFilter,
              ),
        )
        .orderBy(asc(checklistItems.position)),

      deps.db
        .select()
        .from(attachments)
        .where(
          sinceIso
            ? and(
                eq(attachments.tripId, tripId),
                isNull(attachments.deletedAt),
                gte(attachments.createdAt, sinceIso),
              )
            : and(eq(attachments.tripId, tripId), isNull(attachments.deletedAt)),
        )
        .orderBy(asc(attachments.createdAt)),
    ]);

    const expenseIds = expenseRows.map((e) => e.id);
    const splitRows =
      expenseIds.length > 0
        ? await deps.db
            .select()
            .from(expenseSplits)
            .where(inArray(expenseSplits.expenseId, expenseIds))
        : [];

    let deleted = {
      days: [] as string[],
      stops: [] as string[],
      bookings: [] as string[],
      expenses: [] as string[],
      checklists: [] as string[],
      checklistItems: [] as string[],
      attachments: [] as string[],
    };

    if (sinceIso) {
      const [
        deletedDays,
        deletedStops,
        deletedBookings,
        deletedExpenses,
        deletedChecklists,
        deletedChecklistItems,
        deletedAttachments,
      ] = await Promise.all([
        deps.db
          .select({ id: tripDays.id })
          .from(tripDays)
          .where(
            and(
              eq(tripDays.tripId, tripId),
              isNotNull(tripDays.deletedAt),
              gte(tripDays.deletedAt, sinceIso),
            ),
          ),
        deps.db
          .select({ id: stops.id })
          .from(stops)
          .where(
            and(
              eq(stops.tripId, tripId),
              isNotNull(stops.deletedAt),
              gte(stops.deletedAt, sinceIso),
            ),
          ),
        deps.db
          .select({ id: bookings.id })
          .from(bookings)
          .where(
            and(
              eq(bookings.tripId, tripId),
              isNotNull(bookings.deletedAt),
              gte(bookings.deletedAt, sinceIso),
            ),
          ),
        deps.db
          .select({ id: expenses.id })
          .from(expenses)
          .where(
            and(
              eq(expenses.tripId, tripId),
              isNotNull(expenses.deletedAt),
              gte(expenses.deletedAt, sinceIso),
            ),
          ),
        deps.db
          .select({ id: checklists.id })
          .from(checklists)
          .where(
            and(
              eq(checklists.tripId, tripId),
              isNotNull(checklists.deletedAt),
              gte(checklists.deletedAt, sinceIso),
              checklistVisibilityFilter,
            ),
          ),
        deps.db
          .select({ id: checklistItems.id })
          .from(checklistItems)
          .innerJoin(checklists, eq(checklistItems.checklistId, checklists.id))
          .where(
            and(
              eq(checklistItems.tripId, tripId),
              eq(checklists.tripId, tripId),
              isNotNull(checklistItems.deletedAt),
              gte(checklistItems.deletedAt, sinceIso),
              checklistVisibilityFilter,
            ),
          ),
        deps.db
          .select({ id: attachments.id })
          .from(attachments)
          .where(
            and(
              eq(attachments.tripId, tripId),
              isNotNull(attachments.deletedAt),
              gte(attachments.deletedAt, sinceIso),
            ),
          ),
      ]);

      deleted = {
        days: deletedDays.map((r) => r.id),
        stops: deletedStops.map((r) => r.id),
        bookings: deletedBookings.map((r) => r.id),
        expenses: deletedExpenses.map((r) => r.id),
        checklists: deletedChecklists.map((r) => r.id),
        checklistItems: deletedChecklistItems.map((r) => r.id),
        attachments: deletedAttachments.map((r) => r.id),
      };
    }

    const serializedBookings = bookingRows.map((row) => {
      const confirmationCode = row.confirmationCodeEncrypted
        ? decryptSecret(row.confirmationCodeEncrypted, deps.config.ENCRYPTION_KEY)
        : null;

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
    });

    return c.json(
      {
        serverTime,
        isFullSync,
        trip,
        members,
        days: dayRows.map(({ deletedAt: _deleted, ...rest }) => rest),
        stops: stopRows.map(({ deletedAt: _deleted, ...rest }) => rest),
        bookings: serializedBookings,
        expenses: expenseRows.map(({ deletedAt: _deleted, ...rest }) => rest),
        expenseSplits: splitRows,
        checklists: checklistRows.map(({ deletedAt: _deleted, ...rest }) => rest),
        checklistItems: checklistItemRows,
        attachments: attachmentRows.map(({ deletedAt: _deleted, ...rest }) => rest),
        deleted,
      },
      200,
    );
  });

  return router;
}
