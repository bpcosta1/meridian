import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, isNotNull, isNull, ne, or, sql } from "drizzle-orm";
import {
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
import { decryptSecret, generateOpaqueToken } from "../../lib/crypto";
import { badRequest, forbidden, notFound } from "../../lib/errors";
import type { AppDeps, AuthUser } from "../../lib/openapi";
import type { ExportBookingItem } from "./export";

const MS_PER_DAY = 86_400_000;
const MAX_AUTO_DAYS = 60;

function parseCalendarDateUtc(dateStr: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    throw badRequest(`Invalid date '${dateStr}', expected YYYY-MM-DD`, undefined, "INVALID_DATE");
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ms = Date.UTC(year, month - 1, day);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw badRequest(`Invalid calendar date '${dateStr}'`, undefined, "INVALID_DATE");
  }
  return ms;
}

function validateTripDateRange(
  startDate: string | null | undefined,
  endDate: string | null | undefined,
): number {
  const startMs = startDate ? parseCalendarDateUtc(startDate) : null;
  const endMs = endDate ? parseCalendarDateUtc(endDate) : null;

  if (startMs !== null && endMs !== null) {
    if (endMs < startMs) {
      throw badRequest("endDate must be on or after startDate", undefined, "INVALID_DATE_RANGE");
    }
    const dayCount = Math.floor((endMs - startMs) / MS_PER_DAY) + 1;
    if (dayCount > MAX_AUTO_DAYS) {
      throw badRequest(
        `Trip date range cannot exceed ${MAX_AUTO_DAYS} days`,
        undefined,
        "DATE_RANGE_TOO_LONG",
      );
    }
    return dayCount;
  }
  return 0;
}

async function assertHostedTripQuota(deps: AppDeps, userId: string): Promise<void> {
  if (deps.config.DEPLOYMENT_MODE !== "hosted") return;
  const rows = await deps.db
    .select({ n: sql<number>`count(*)` })
    .from(trips)
    .where(eq(trips.ownerId, userId));
  const ownedCount = Number(rows[0]?.n ?? 0);
  if (ownedCount >= deps.config.HOSTED_MAX_TRIPS_PER_USER) {
    throw forbidden(
      `Hosted trip limit of ${deps.config.HOSTED_MAX_TRIPS_PER_USER} trips reached`,
      "HOSTED_TRIP_LIMIT_REACHED",
    );
  }
}

function escapeLikePattern(term: string): string {
  return term.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

function parseMetadata(metadataJson: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(metadataJson);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Ignore malformed metadata JSON and fall back to empty object.
  }
  return {};
}

export function serializeBookingForExport(
  row: typeof bookings.$inferSelect,
  encryptionKey: string,
): ExportBookingItem {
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

export async function listUserTrips(
  deps: AppDeps,
  userId: string,
  filters: { archived?: "true" | "false"; search?: string },
) {
  const conditions = [eq(tripMembers.userId, userId)];

  if (filters.archived === "true") {
    conditions.push(isNotNull(trips.archivedAt));
  } else if (filters.archived === "false") {
    conditions.push(isNull(trips.archivedAt));
  }

  const trimmedSearch = filters.search?.trim();
  if (trimmedSearch) {
    const pattern = `%${escapeLikePattern(trimmedSearch.toLowerCase())}%`;
    conditions.push(
      sql`(
        lower(coalesce(${trips.title}, '')) like ${pattern} escape '\\'
        or lower(coalesce(${trips.destination}, '')) like ${pattern} escape '\\'
        or lower(coalesce(${trips.subtitle}, '')) like ${pattern} escape '\\'
      )`,
    );
  }

  const rows = await deps.db
    .select({
      trip: trips,
      role: tripMembers.role,
    })
    .from(tripMembers)
    .innerJoin(trips, eq(trips.id, tripMembers.tripId))
    .where(and(...conditions))
    .orderBy(desc(trips.updatedAt));

  if (rows.length === 0) {
    return [];
  }

  const tripIds = rows.map((r) => r.trip.id);

  const [dayCounts, stopCounts] = await Promise.all([
    deps.db
      .select({
        tripId: tripDays.tripId,
        count: sql<number>`count(*)`,
      })
      .from(tripDays)
      .where(and(inArray(tripDays.tripId, tripIds), isNull(tripDays.deletedAt)))
      .groupBy(tripDays.tripId),
    deps.db
      .select({
        tripId: stops.tripId,
        count: sql<number>`count(*)`,
      })
      .from(stops)
      .where(and(inArray(stops.tripId, tripIds), isNull(stops.deletedAt)))
      .groupBy(stops.tripId),
  ]);

  const dayCountMap = new Map(dayCounts.map((r) => [r.tripId, Number(r.count)]));
  const stopCountMap = new Map(stopCounts.map((r) => [r.tripId, Number(r.count)]));

  return rows.map((r) => ({
    ...r.trip,
    role: r.role,
    dayCount: dayCountMap.get(r.trip.id) ?? 0,
    stopCount: stopCountMap.get(r.trip.id) ?? 0,
  }));
}

export async function createTrip(
  deps: AppDeps,
  user: AuthUser,
  input: {
    title: string;
    subtitle?: string | null;
    destination?: string | null;
    startDate?: string | null;
    endDate?: string | null;
    timezone?: string;
    currency?: string;
    coverImageUrl?: string | null;
    centerLat?: number | null;
    centerLng?: number | null;
    defaultZoom?: number;
    budgetCents?: number | null;
  },
) {
  await assertHostedTripQuota(deps, user.id);

  const dayCount = validateTripDateRange(input.startDate, input.endDate);
  const now = new Date().toISOString();
  const id = randomUUID();

  await deps.db.transaction(async (tx) => {
    await tx.insert(trips).values({
      id,
      ownerId: user.id,
      title: input.title,
      subtitle: input.subtitle ?? null,
      destination: input.destination ?? null,
      startDate: input.startDate ?? null,
      endDate: input.endDate ?? null,
      timezone: input.timezone ?? "UTC",
      currency: input.currency ?? "USD",
      coverImageUrl: input.coverImageUrl ?? null,
      centerLat: input.centerLat ?? null,
      centerLng: input.centerLng ?? null,
      defaultZoom: input.defaultZoom ?? 12,
      budgetCents: input.budgetCents ?? null,
      visibility: "private",
      shareToken: null,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    await tx.insert(tripMembers).values({
      id: randomUUID(),
      tripId: id,
      userId: user.id,
      role: "owner",
      joinedAt: now,
    });

    if (dayCount > 0 && input.startDate) {
      const startMs = parseCalendarDateUtc(input.startDate);
      const dayRows = Array.from({ length: dayCount }, (_, i) => ({
        id: randomUUID(),
        tripId: id,
        dayIndex: i,
        date: new Date(startMs + i * MS_PER_DAY).toISOString().slice(0, 10),
        title: `Day ${i + 1}`,
        notes: null,
        color: null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      }));
      await tx.insert(tripDays).values(dayRows);
    }
  });

  const created = await deps.db.select().from(trips).where(eq(trips.id, id)).limit(1);
  return created[0]!;
}

export async function getTripDetail(deps: AppDeps, tripId: string) {
  const tripRows = await deps.db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
  const trip = tripRows[0];
  if (!trip) {
    throw notFound("Trip not found");
  }

  const [dayCountRows, stopCountRows, bookingCountRows, members] = await Promise.all([
    deps.db
      .select({ count: sql<number>`count(*)` })
      .from(tripDays)
      .where(and(eq(tripDays.tripId, tripId), isNull(tripDays.deletedAt))),
    deps.db
      .select({ count: sql<number>`count(*)` })
      .from(stops)
      .where(and(eq(stops.tripId, tripId), isNull(stops.deletedAt))),
    deps.db
      .select({ count: sql<number>`count(*)` })
      .from(bookings)
      .where(and(eq(bookings.tripId, tripId), isNull(bookings.deletedAt))),
    deps.db
      .select({
        id: tripMembers.id,
        userId: tripMembers.userId,
        email: users.email,
        name: users.name,
        avatarUrl: users.avatarUrl,
        role: tripMembers.role,
        joinedAt: tripMembers.joinedAt,
      })
      .from(tripMembers)
      .innerJoin(users, eq(tripMembers.userId, users.id))
      .where(eq(tripMembers.tripId, tripId))
      .orderBy(asc(tripMembers.joinedAt)),
  ]);

  return {
    trip,
    counts: {
      dayCount: Number(dayCountRows[0]?.count ?? 0),
      stopCount: Number(stopCountRows[0]?.count ?? 0),
      bookingCount: Number(bookingCountRows[0]?.count ?? 0),
    },
    members,
  };
}

export async function updateTrip(
  deps: AppDeps,
  tripId: string,
  actorId: string,
  patch: {
    title?: string;
    subtitle?: string | null;
    destination?: string | null;
    startDate?: string | null;
    endDate?: string | null;
    timezone?: string;
    currency?: string;
    coverImageUrl?: string | null;
    centerLat?: number | null;
    centerLng?: number | null;
    defaultZoom?: number;
    budgetCents?: number | null;
    archived?: boolean;
    archivedAt?: string | null;
  },
) {
  const existingRows = await deps.db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
  const existing = existingRows[0];
  if (!existing) {
    throw notFound("Trip not found");
  }

  const nextStartDate = patch.startDate !== undefined ? patch.startDate : existing.startDate;
  const nextEndDate = patch.endDate !== undefined ? patch.endDate : existing.endDate;
  if (patch.startDate !== undefined || patch.endDate !== undefined) {
    validateTripDateRange(nextStartDate, nextEndDate);
  }

  const now = new Date().toISOString();
  const updates: Partial<typeof trips.$inferInsert> = {
    updatedAt: now,
  };

  if (patch.title !== undefined) updates.title = patch.title;
  if (patch.subtitle !== undefined) updates.subtitle = patch.subtitle;
  if (patch.destination !== undefined) updates.destination = patch.destination;
  if (patch.startDate !== undefined) updates.startDate = patch.startDate;
  if (patch.endDate !== undefined) updates.endDate = patch.endDate;
  if (patch.timezone !== undefined) updates.timezone = patch.timezone;
  if (patch.currency !== undefined) updates.currency = patch.currency;
  if (patch.coverImageUrl !== undefined) updates.coverImageUrl = patch.coverImageUrl;
  if (patch.centerLat !== undefined) updates.centerLat = patch.centerLat;
  if (patch.centerLng !== undefined) updates.centerLng = patch.centerLng;
  if (patch.defaultZoom !== undefined) updates.defaultZoom = patch.defaultZoom;
  if (patch.budgetCents !== undefined) updates.budgetCents = patch.budgetCents;

  if (patch.archived !== undefined) {
    updates.archivedAt = patch.archived ? now : null;
  } else if (patch.archivedAt !== undefined) {
    updates.archivedAt = patch.archivedAt;
  }

  await deps.db.update(trips).set(updates).where(eq(trips.id, tripId));

  const updatedRows = await deps.db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
  const updated = updatedRows[0]!;

  deps.realtime.broadcast(tripId, {
    type: "trip.updated",
    actorId,
    payload: { trip: updated },
  });

  return updated;
}

export async function deleteTrip(deps: AppDeps, tripId: string, actorId: string): Promise<void> {
  const existing = await deps.db
    .select({ id: trips.id })
    .from(trips)
    .where(eq(trips.id, tripId))
    .limit(1);
  if (!existing[0]) {
    throw notFound("Trip not found");
  }

  await deps.db.delete(trips).where(eq(trips.id, tripId));

  deps.realtime.broadcast(tripId, {
    type: "trip.deleted",
    actorId,
    payload: { tripId },
  });
}

export async function duplicateTrip(
  deps: AppDeps,
  tripId: string,
  user: AuthUser,
  titleOverride?: string,
) {
  await assertHostedTripQuota(deps, user.id);

  const newTripId = randomUUID();
  const now = new Date().toISOString();

  await deps.db.transaction(async (tx) => {
    const sourceRows = await tx.select().from(trips).where(eq(trips.id, tripId)).limit(1);
    const source = sourceRows[0];
    if (!source) {
      throw notFound("Trip not found");
    }

    await tx.insert(trips).values({
      id: newTripId,
      ownerId: user.id,
      title: titleOverride ?? `${source.title} (Copy)`,
      subtitle: source.subtitle,
      destination: source.destination,
      startDate: source.startDate,
      endDate: source.endDate,
      timezone: source.timezone,
      currency: source.currency,
      coverImageUrl: source.coverImageUrl,
      centerLat: source.centerLat,
      centerLng: source.centerLng,
      defaultZoom: source.defaultZoom,
      budgetCents: source.budgetCents,
      visibility: "private",
      shareToken: null,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    await tx.insert(tripMembers).values({
      id: randomUUID(),
      tripId: newTripId,
      userId: user.id,
      role: "owner",
      joinedAt: now,
    });

    const sourceDays = await tx
      .select()
      .from(tripDays)
      .where(and(eq(tripDays.tripId, tripId), isNull(tripDays.deletedAt)))
      .orderBy(asc(tripDays.dayIndex));

    const dayIdMap = new Map<string, string>();
    if (sourceDays.length > 0) {
      const clonedDays = sourceDays.map((day) => {
        const clonedDayId = randomUUID();
        dayIdMap.set(day.id, clonedDayId);
        return {
          id: clonedDayId,
          tripId: newTripId,
          dayIndex: day.dayIndex,
          date: day.date,
          title: day.title,
          notes: day.notes,
          color: day.color,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        };
      });
      await tx.insert(tripDays).values(clonedDays);
    }

    const sourceStops = await tx
      .select()
      .from(stops)
      .where(and(eq(stops.tripId, tripId), isNull(stops.deletedAt)))
      .orderBy(asc(stops.position));

    if (sourceStops.length > 0) {
      const clonedStops = sourceStops.map((stop) => ({
        id: randomUUID(),
        tripId: newTripId,
        dayId: stop.dayId ? (dayIdMap.get(stop.dayId) ?? null) : null,
        position: stop.position,
        name: stop.name,
        category: stop.category,
        address: stop.address,
        lat: stop.lat,
        lng: stop.lng,
        externalPlaceId: stop.externalPlaceId,
        startTime: stop.startTime,
        durationMinutes: stop.durationMinutes,
        notes: stop.notes,
        url: stop.url,
        phone: stop.phone,
        estimatedCostCents: stop.estimatedCostCents,
        currency: stop.currency,
        visited: stop.visited,
        transportModeToNext: stop.transportModeToNext,
        createdById: user.id,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      }));
      await tx.insert(stops).values(clonedStops);
    }

    const sharedChecklists = await tx
      .select()
      .from(checklists)
      .where(
        and(
          eq(checklists.tripId, tripId),
          eq(checklists.isPersonal, false),
          isNull(checklists.deletedAt),
        ),
      )
      .orderBy(asc(checklists.position));

    if (sharedChecklists.length > 0) {
      const checklistIdMap = new Map<string, string>();
      const clonedChecklists = sharedChecklists.map((cl) => {
        const clonedChecklistId = randomUUID();
        checklistIdMap.set(cl.id, clonedChecklistId);
        return {
          id: clonedChecklistId,
          tripId: newTripId,
          title: cl.title,
          kind: cl.kind,
          isPersonal: false,
          ownerId: user.id,
          position: cl.position,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        };
      });
      await tx.insert(checklists).values(clonedChecklists);

      const sourceChecklistIds = sharedChecklists.map((cl) => cl.id);
      const sourceItems = await tx
        .select()
        .from(checklistItems)
        .where(
          and(
            eq(checklistItems.tripId, tripId),
            inArray(checklistItems.checklistId, sourceChecklistIds),
            isNull(checklistItems.deletedAt),
          ),
        )
        .orderBy(asc(checklistItems.position));

      if (sourceItems.length > 0) {
        const clonedItems = sourceItems.map((item) => ({
          id: randomUUID(),
          checklistId: checklistIdMap.get(item.checklistId)!,
          tripId: newTripId,
          label: item.label,
          checked: item.checked,
          assigneeUserId: null,
          position: item.position,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        }));
        await tx.insert(checklistItems).values(clonedItems);
      }
    }
  });

  const created = await deps.db.select().from(trips).where(eq(trips.id, newTripId)).limit(1);
  return created[0]!;
}

export async function updateTripSharing(
  deps: AppDeps,
  tripId: string,
  actorId: string,
  input: { visibility: "private" | "link" | "public"; rotateToken?: boolean },
) {
  const existingRows = await deps.db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
  const existing = existingRows[0];
  if (!existing) {
    throw notFound("Trip not found");
  }

  let nextShareToken: string | null = null;
  if (input.visibility !== "private") {
    if (!existing.shareToken || input.rotateToken === true) {
      nextShareToken = generateOpaqueToken(16);
    } else {
      nextShareToken = existing.shareToken;
    }
  }

  const now = new Date().toISOString();
  await deps.db
    .update(trips)
    .set({
      visibility: input.visibility,
      shareToken: nextShareToken,
      updatedAt: now,
    })
    .where(eq(trips.id, tripId));

  const updatedRows = await deps.db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
  const updated = updatedRows[0]!;

  deps.realtime.broadcast(tripId, {
    type: "trip.updated",
    actorId,
    payload: { trip: updated },
  });

  return updated;
}

export async function getPublicTripByShareToken(deps: AppDeps, shareToken: string) {
  const tripRows = await deps.db
    .select()
    .from(trips)
    .where(and(eq(trips.shareToken, shareToken), ne(trips.visibility, "private")))
    .limit(1);

  const trip = tripRows[0];
  if (!trip) {
    throw notFound("Shared trip not found");
  }

  const [dayRows, stopRows] = await Promise.all([
    deps.db
      .select({
        id: tripDays.id,
        tripId: tripDays.tripId,
        dayIndex: tripDays.dayIndex,
        date: tripDays.date,
        title: tripDays.title,
        notes: tripDays.notes,
        color: tripDays.color,
        createdAt: tripDays.createdAt,
        updatedAt: tripDays.updatedAt,
      })
      .from(tripDays)
      .where(and(eq(tripDays.tripId, trip.id), isNull(tripDays.deletedAt)))
      .orderBy(asc(tripDays.dayIndex)),
    deps.db
      .select({
        id: stops.id,
        tripId: stops.tripId,
        dayId: stops.dayId,
        position: stops.position,
        name: stops.name,
        category: stops.category,
        address: stops.address,
        lat: stops.lat,
        lng: stops.lng,
        externalPlaceId: stops.externalPlaceId,
        startTime: stops.startTime,
        durationMinutes: stops.durationMinutes,
        notes: stops.notes,
        url: stops.url,
        phone: stops.phone,
        estimatedCostCents: stops.estimatedCostCents,
        currency: stops.currency,
        visited: stops.visited,
        transportModeToNext: stops.transportModeToNext,
        createdAt: stops.createdAt,
        updatedAt: stops.updatedAt,
      })
      .from(stops)
      .where(and(eq(stops.tripId, trip.id), isNull(stops.deletedAt)))
      .orderBy(asc(stops.position)),
  ]);

  return {
    trip: {
      id: trip.id,
      title: trip.title,
      subtitle: trip.subtitle,
      destination: trip.destination,
      startDate: trip.startDate,
      endDate: trip.endDate,
      timezone: trip.timezone,
      currency: trip.currency,
      coverImageUrl: trip.coverImageUrl,
      centerLat: trip.centerLat,
      centerLng: trip.centerLng,
      defaultZoom: trip.defaultZoom,
      visibility: trip.visibility,
      createdAt: trip.createdAt,
      updatedAt: trip.updatedAt,
    },
    days: dayRows,
    stops: stopRows,
  };
}

export async function loadTripExportData(deps: AppDeps, tripId: string, userId: string) {
  const tripRows = await deps.db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
  const trip = tripRows[0];
  if (!trip) {
    throw notFound("Trip not found");
  }

  const [dayRows, stopRows, bookingRows, expenseRows, checklistRows] = await Promise.all([
    deps.db
      .select()
      .from(tripDays)
      .where(and(eq(tripDays.tripId, tripId), isNull(tripDays.deletedAt)))
      .orderBy(asc(tripDays.dayIndex)),
    deps.db
      .select()
      .from(stops)
      .where(and(eq(stops.tripId, tripId), isNull(stops.deletedAt)))
      .orderBy(asc(stops.position)),
    deps.db
      .select()
      .from(bookings)
      .where(and(eq(bookings.tripId, tripId), isNull(bookings.deletedAt)))
      .orderBy(asc(bookings.startsAt), asc(bookings.createdAt)),
    deps.db
      .select()
      .from(expenses)
      .where(and(eq(expenses.tripId, tripId), isNull(expenses.deletedAt)))
      .orderBy(asc(expenses.createdAt)),
    deps.db
      .select()
      .from(checklists)
      .where(
        and(
          eq(checklists.tripId, tripId),
          isNull(checklists.deletedAt),
          or(eq(checklists.isPersonal, false), eq(checklists.ownerId, userId)),
        ),
      )
      .orderBy(asc(checklists.position)),
  ]);

  const expenseIds = expenseRows.map((e) => e.id);
  const checklistIds = checklistRows.map((c) => c.id);

  const [splitRows, itemRows] = await Promise.all([
    expenseIds.length > 0
      ? deps.db.select().from(expenseSplits).where(inArray(expenseSplits.expenseId, expenseIds))
      : Promise.resolve([]),
    checklistIds.length > 0
      ? deps.db
          .select()
          .from(checklistItems)
          .where(
            and(
              eq(checklistItems.tripId, tripId),
              inArray(checklistItems.checklistId, checklistIds),
              isNull(checklistItems.deletedAt),
            ),
          )
          .orderBy(asc(checklistItems.position))
      : Promise.resolve([]),
  ]);

  const serializedBookings = bookingRows.map((row) =>
    serializeBookingForExport(row, deps.config.ENCRYPTION_KEY),
  );

  return {
    trip,
    days: dayRows,
    stops: stopRows,
    bookings: serializedBookings,
    expenses: expenseRows.map(({ deletedAt: _deleted, ...rest }) => rest),
    expenseSplits: splitRows,
    checklists: checklistRows.map(({ deletedAt: _deleted, ...rest }) => rest),
    checklistItems: itemRows.map(({ deletedAt: _deleted, ...rest }) => rest),
    rawDays: dayRows,
    rawStops: stopRows,
  };
}
