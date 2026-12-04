import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import {
  bookings,
  expenseSplits,
  expenses,
  stops,
  tripMembers,
  trips,
  users,
} from "../../db/schema";
import { badRequest, notFound } from "../../lib/errors";
import type { AppDeps } from "../../lib/openapi";

export type ExpenseRow = typeof expenses.$inferSelect;
export type ExpenseSplitRow = typeof expenseSplits.$inferSelect;

function serializeSplit(row: ExpenseSplitRow) {
  return {
    id: row.id,
    expenseId: row.expenseId,
    userId: row.userId,
    amountCents: row.amountCents,
    settled: row.settled,
    settledAt: row.settledAt,
  };
}

function serializeExpense(row: ExpenseRow, splits: ExpenseSplitRow[]) {
  return {
    id: row.id,
    tripId: row.tripId,
    paidByUserId: row.paidByUserId,
    stopId: row.stopId,
    bookingId: row.bookingId,
    title: row.title,
    category: row.category,
    amountCents: row.amountCents,
    currency: row.currency,
    incurredOn: row.incurredOn,
    splitType: row.splitType,
    notes: row.notes,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    splits: splits.map(serializeSplit),
  };
}

async function getTripMemberIds(deps: AppDeps, tripId: string): Promise<string[]> {
  const rows = await deps.db
    .select({ userId: tripMembers.userId })
    .from(tripMembers)
    .where(eq(tripMembers.tripId, tripId))
    .orderBy(asc(tripMembers.joinedAt), asc(tripMembers.userId));
  return rows.map((r) => r.userId);
}

async function assertReferencesValid(
  deps: AppDeps,
  tripId: string,
  opts: {
    paidByUserId?: string;
    stopId?: string | null;
    bookingId?: string | null;
  },
  memberSet: Set<string>,
): Promise<void> {
  if (opts.paidByUserId !== undefined && !memberSet.has(opts.paidByUserId)) {
    throw badRequest("paidByUserId must be a member of this trip", undefined, "INVALID_PAYER");
  }
  if (opts.stopId) {
    const stopRows = await deps.db
      .select({ id: stops.id })
      .from(stops)
      .where(and(eq(stops.id, opts.stopId), eq(stops.tripId, tripId), isNull(stops.deletedAt)))
      .limit(1);
    if (!stopRows[0]) {
      throw badRequest(
        "Referenced stop does not belong to this trip",
        undefined,
        "INVALID_STOP_REFERENCE",
      );
    }
  }
  if (opts.bookingId) {
    const bookingRows = await deps.db
      .select({ id: bookings.id })
      .from(bookings)
      .where(
        and(
          eq(bookings.id, opts.bookingId),
          eq(bookings.tripId, tripId),
          isNull(bookings.deletedAt),
        ),
      )
      .limit(1);
    if (!bookingRows[0]) {
      throw badRequest(
        "Referenced booking does not belong to this trip",
        undefined,
        "INVALID_BOOKING_REFERENCE",
      );
    }
  }
}

export function computeEqualSplits(
  amountCents: number,
  participantUserIds: string[],
  memberSet: Set<string>,
): Array<{ userId: string; amountCents: number }> {
  if (participantUserIds.length === 0) {
    throw badRequest(
      "At least one participant is required for equal split",
      undefined,
      "EMPTY_PARTICIPANTS",
    );
  }
  const seen = new Set<string>();
  for (const uid of participantUserIds) {
    if (seen.has(uid)) {
      throw badRequest(
        "Duplicate participantUserIds are not allowed",
        undefined,
        "DUPLICATE_PARTICIPANT",
      );
    }
    if (!memberSet.has(uid)) {
      throw badRequest(
        `User ${uid} is not a member of this trip`,
        undefined,
        "INVALID_PARTICIPANT",
      );
    }
    seen.add(uid);
  }

  const n = participantUserIds.length;
  const base = Math.floor(amountCents / n);
  const remainder = amountCents % n;

  return participantUserIds.map((userId, idx) => ({
    userId,
    amountCents: base + (idx < remainder ? 1 : 0),
  }));
}

export function validateExactSplits(
  amountCents: number,
  splits: Array<{ userId: string; amountCents: number }>,
  memberSet: Set<string>,
): Array<{ userId: string; amountCents: number }> {
  if (splits.length === 0) {
    throw badRequest("Splits are required for exact splitType", undefined, "EMPTY_SPLITS");
  }
  const seen = new Set<string>();
  let total = 0;
  for (const s of splits) {
    if (seen.has(s.userId)) {
      throw badRequest("Duplicate userId in exact splits", undefined, "DUPLICATE_SPLIT_USER");
    }
    if (!memberSet.has(s.userId)) {
      throw badRequest(
        `User ${s.userId} is not a member of this trip`,
        undefined,
        "INVALID_SPLIT_USER",
      );
    }
    seen.add(s.userId);
    total += s.amountCents;
  }
  if (total !== amountCents) {
    throw badRequest(
      `Exact split sum (${total}) must equal expense amountCents (${amountCents})`,
      undefined,
      "SPLIT_SUM_MISMATCH",
    );
  }
  return splits;
}

export async function listTripExpenses(deps: AppDeps, tripId: string) {
  const expenseRows = await deps.db
    .select()
    .from(expenses)
    .where(and(eq(expenses.tripId, tripId), isNull(expenses.deletedAt)))
    .orderBy(desc(expenses.incurredOn), desc(expenses.createdAt));

  if (expenseRows.length === 0) {
    return [];
  }

  const expenseIds = expenseRows.map((e) => e.id);
  const splitRows = await deps.db
    .select()
    .from(expenseSplits)
    .where(inArray(expenseSplits.expenseId, expenseIds));

  const splitsByExpense = new Map<string, ExpenseSplitRow[]>();
  for (const s of splitRows) {
    const list = splitsByExpense.get(s.expenseId);
    if (list) {
      list.push(s);
    } else {
      splitsByExpense.set(s.expenseId, [s]);
    }
  }

  return expenseRows.map((e) => serializeExpense(e, splitsByExpense.get(e.id) ?? []));
}

export async function createTripExpense(
  deps: AppDeps,
  tripId: string,
  actorUserId: string,
  input: {
    paidByUserId?: string;
    stopId?: string | null;
    bookingId?: string | null;
    title: string;
    category: (typeof expenses.$inferInsert)["category"];
    amountCents: number;
    currency?: string;
    incurredOn?: string | null;
    splitType: "equal" | "exact" | "none";
    participantUserIds?: string[];
    splits?: Array<{ userId: string; amountCents: number }>;
    notes?: string | null;
  },
) {
  const memberIds = await getTripMemberIds(deps, tripId);
  const memberSet = new Set(memberIds);
  const paidByUserId = input.paidByUserId ?? actorUserId;

  await assertReferencesValid(
    deps,
    tripId,
    {
      paidByUserId,
      stopId: input.stopId,
      bookingId: input.bookingId,
    },
    memberSet,
  );

  let currency = input.currency;
  if (!currency) {
    const tripRows = await deps.db
      .select({ currency: trips.currency })
      .from(trips)
      .where(eq(trips.id, tripId))
      .limit(1);
    currency = tripRows[0]?.currency ?? "USD";
  }

  let computedSplits: Array<{ userId: string; amountCents: number }> = [];
  if (input.splitType === "equal") {
    const participants = input.participantUserIds ?? memberIds;
    computedSplits = computeEqualSplits(input.amountCents, participants, memberSet);
  } else if (input.splitType === "exact") {
    computedSplits = validateExactSplits(input.amountCents, input.splits ?? [], memberSet);
  }

  const now = new Date().toISOString();
  const expenseId = randomUUID();

  const { createdExpense, createdSplits } = await deps.db.transaction(async (tx) => {
    const [exp] = await tx
      .insert(expenses)
      .values({
        id: expenseId,
        tripId,
        paidByUserId,
        stopId: input.stopId ?? null,
        bookingId: input.bookingId ?? null,
        title: input.title,
        category: input.category,
        amountCents: input.amountCents,
        currency,
        incurredOn: input.incurredOn ?? null,
        splitType: input.splitType,
        notes: input.notes ?? null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      })
      .returning();

    if (!exp) {
      throw new Error("Failed to insert expense");
    }

    let splitsInserted: ExpenseSplitRow[] = [];
    if (computedSplits.length > 0) {
      splitsInserted = await tx
        .insert(expenseSplits)
        .values(
          computedSplits.map((s) => ({
            id: randomUUID(),
            expenseId,
            userId: s.userId,
            amountCents: s.amountCents,
            settled: false,
            settledAt: null,
          })),
        )
        .returning();
    }

    return { createdExpense: exp, createdSplits: splitsInserted };
  });

  const serialized = serializeExpense(createdExpense, createdSplits);
  deps.realtime.broadcast(tripId, {
    type: "expense.created",
    actorId: actorUserId,
    payload: { expense: serialized },
  });

  return serialized;
}

export async function updateTripExpense(
  deps: AppDeps,
  tripId: string,
  expenseId: string,
  actorUserId: string,
  input: {
    paidByUserId?: string;
    stopId?: string | null;
    bookingId?: string | null;
    title?: string;
    category?: (typeof expenses.$inferInsert)["category"];
    amountCents?: number;
    currency?: string;
    incurredOn?: string | null;
    splitType?: "equal" | "exact" | "none";
    participantUserIds?: string[];
    splits?: Array<{ userId: string; amountCents: number }>;
    notes?: string | null;
  },
) {
  const existingRows = await deps.db
    .select()
    .from(expenses)
    .where(and(eq(expenses.id, expenseId), eq(expenses.tripId, tripId), isNull(expenses.deletedAt)))
    .limit(1);

  const existing = existingRows[0];
  if (!existing) {
    throw notFound("Expense not found");
  }

  const memberIds = await getTripMemberIds(deps, tripId);
  const memberSet = new Set(memberIds);

  await assertReferencesValid(
    deps,
    tripId,
    {
      paidByUserId: input.paidByUserId,
      stopId: input.stopId,
      bookingId: input.bookingId,
    },
    memberSet,
  );

  const existingSplits = await deps.db
    .select()
    .from(expenseSplits)
    .where(eq(expenseSplits.expenseId, expenseId));

  const effectiveAmountCents = input.amountCents ?? existing.amountCents;
  const effectiveSplitType = input.splitType ?? existing.splitType;
  const shouldRecomputeSplits =
    input.splitType !== undefined ||
    input.amountCents !== undefined ||
    input.participantUserIds !== undefined ||
    input.splits !== undefined;

  let nextSplits: Array<{ userId: string; amountCents: number }> | null = null;
  if (shouldRecomputeSplits) {
    if (effectiveSplitType === "none") {
      nextSplits = [];
    } else if (effectiveSplitType === "equal") {
      const participants =
        input.participantUserIds ??
        (existing.splitType === "equal" && existingSplits.length > 0
          ? existingSplits.map((s) => s.userId)
          : memberIds);
      nextSplits = computeEqualSplits(effectiveAmountCents, participants, memberSet);
    } else if (effectiveSplitType === "exact") {
      if (input.splits !== undefined) {
        nextSplits = validateExactSplits(effectiveAmountCents, input.splits, memberSet);
      } else {
        const existingTotal = existingSplits.reduce((acc, s) => acc + s.amountCents, 0);
        if (
          existing.splitType !== "exact" ||
          existingSplits.length === 0 ||
          existingTotal !== effectiveAmountCents
        ) {
          throw badRequest(
            "Exact splits must be provided and sum to amountCents",
            undefined,
            "SPLIT_SUM_MISMATCH",
          );
        }
      }
    }
  }

  const now = new Date().toISOString();

  const { updatedExpense, finalSplits } = await deps.db.transaction(async (tx) => {
    const updates: Partial<typeof expenses.$inferInsert> = {
      updatedAt: now,
    };
    if (input.paidByUserId !== undefined) updates.paidByUserId = input.paidByUserId;
    if (input.stopId !== undefined) updates.stopId = input.stopId;
    if (input.bookingId !== undefined) updates.bookingId = input.bookingId;
    if (input.title !== undefined) updates.title = input.title;
    if (input.category !== undefined) updates.category = input.category;
    if (input.amountCents !== undefined) updates.amountCents = input.amountCents;
    if (input.currency !== undefined) updates.currency = input.currency;
    if (input.incurredOn !== undefined) updates.incurredOn = input.incurredOn;
    if (input.splitType !== undefined) updates.splitType = input.splitType;
    if (input.notes !== undefined) updates.notes = input.notes;

    const [exp] = await tx
      .update(expenses)
      .set(updates)
      .where(
        and(eq(expenses.id, expenseId), eq(expenses.tripId, tripId), isNull(expenses.deletedAt)),
      )
      .returning();

    if (!exp) {
      throw notFound("Expense not found");
    }

    let currentSplits = existingSplits;
    if (nextSplits !== null) {
      await tx.delete(expenseSplits).where(eq(expenseSplits.expenseId, expenseId));
      if (nextSplits.length > 0) {
        currentSplits = await tx
          .insert(expenseSplits)
          .values(
            nextSplits.map((s) => ({
              id: randomUUID(),
              expenseId,
              userId: s.userId,
              amountCents: s.amountCents,
              settled: false,
              settledAt: null,
            })),
          )
          .returning();
      } else {
        currentSplits = [];
      }
    }

    return { updatedExpense: exp, finalSplits: currentSplits };
  });

  const serialized = serializeExpense(updatedExpense, finalSplits);
  deps.realtime.broadcast(tripId, {
    type: "expense.updated",
    actorId: actorUserId,
    payload: { expense: serialized },
  });

  return serialized;
}

export async function deleteTripExpense(
  deps: AppDeps,
  tripId: string,
  expenseId: string,
  actorUserId: string,
) {
  const now = new Date().toISOString();
  const [deleted] = await deps.db
    .update(expenses)
    .set({ deletedAt: now, updatedAt: now })
    .where(and(eq(expenses.id, expenseId), eq(expenses.tripId, tripId), isNull(expenses.deletedAt)))
    .returning({ id: expenses.id });

  if (!deleted) {
    throw notFound("Expense not found");
  }

  deps.realtime.broadcast(tripId, {
    type: "expense.deleted",
    actorId: actorUserId,
    payload: { expenseId },
  });
}

export async function updateExpenseSplitSettled(
  deps: AppDeps,
  tripId: string,
  expenseId: string,
  splitId: string,
  actorUserId: string,
  settled: boolean,
) {
  const expenseRows = await deps.db
    .select({ id: expenses.id })
    .from(expenses)
    .where(and(eq(expenses.id, expenseId), eq(expenses.tripId, tripId), isNull(expenses.deletedAt)))
    .limit(1);

  if (!expenseRows[0]) {
    throw notFound("Expense not found");
  }

  const now = new Date().toISOString();
  const [updated] = await deps.db
    .update(expenseSplits)
    .set({
      settled,
      settledAt: settled ? now : null,
    })
    .where(and(eq(expenseSplits.id, splitId), eq(expenseSplits.expenseId, expenseId)))
    .returning();

  if (!updated) {
    throw notFound("Expense split not found");
  }

  const split = serializeSplit(updated);
  deps.realtime.broadcast(tripId, {
    type: "expense.split_updated",
    actorId: actorUserId,
    payload: { expenseId, split },
  });

  return split;
}

export async function getTripExpenseSummary(deps: AppDeps, tripId: string) {
  const tripRows = await deps.db
    .select({
      budgetCents: trips.budgetCents,
      currency: trips.currency,
    })
    .from(trips)
    .where(eq(trips.id, tripId))
    .limit(1);

  const trip = tripRows[0];
  if (!trip) {
    throw notFound("Trip not found");
  }

  const memberRows = await deps.db
    .select({
      userId: tripMembers.userId,
      name: users.name,
    })
    .from(tripMembers)
    .innerJoin(users, eq(tripMembers.userId, users.id))
    .where(eq(tripMembers.tripId, tripId));

  const userNameById = new Map<string, string>();
  for (const m of memberRows) {
    userNameById.set(m.userId, m.name);
  }

  const expenseRows = await deps.db
    .select()
    .from(expenses)
    .where(and(eq(expenses.tripId, tripId), isNull(expenses.deletedAt)));

  const splitRows =
    expenseRows.length > 0
      ? await deps.db
          .select()
          .from(expenseSplits)
          .where(
            inArray(
              expenseSplits.expenseId,
              expenseRows.map((e) => e.id),
            ),
          )
      : [];

  // Ensure any non-member user referenced in historical expenses/splits still has a display name.
  const missingUserIds = new Set<string>();
  for (const e of expenseRows) {
    if (!userNameById.has(e.paidByUserId)) missingUserIds.add(e.paidByUserId);
  }
  for (const s of splitRows) {
    if (!userNameById.has(s.userId)) missingUserIds.add(s.userId);
  }
  if (missingUserIds.size > 0) {
    const extraUsers = await deps.db
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(inArray(users.id, Array.from(missingUserIds)));
    for (const u of extraUsers) {
      userNameById.set(u.id, u.name);
    }
  }

  const totalsByCurrency: Record<string, number> = {};
  const categoryMap = new Map<
    string,
    { category: ExpenseRow["category"]; currency: string; totalCents: number; count: number }
  >();
  let spentInTripCurrencyCents = 0;

  const splitsByExpense = new Map<string, ExpenseSplitRow[]>();
  for (const s of splitRows) {
    const arr = splitsByExpense.get(s.expenseId);
    if (arr) arr.push(s);
    else splitsByExpense.set(s.expenseId, [s]);
  }

  const expensesByCurrency = new Map<string, ExpenseRow[]>();

  for (const e of expenseRows) {
    totalsByCurrency[e.currency] = (totalsByCurrency[e.currency] ?? 0) + e.amountCents;
    if (e.currency === trip.currency) {
      spentInTripCurrencyCents += e.amountCents;
    }

    const catKey = `${e.currency}::${e.category}`;
    const existingCat = categoryMap.get(catKey);
    if (existingCat) {
      existingCat.totalCents += e.amountCents;
      existingCat.count += 1;
    } else {
      categoryMap.set(catKey, {
        category: e.category,
        currency: e.currency,
        totalCents: e.amountCents,
        count: 1,
      });
    }

    const curList = expensesByCurrency.get(e.currency);
    if (curList) curList.push(e);
    else expensesByCurrency.set(e.currency, [e]);
  }

  const totalsByCategory = Array.from(categoryMap.values()).sort((a, b) => {
    if (a.currency !== b.currency) return a.currency.localeCompare(b.currency);
    return a.category.localeCompare(b.category);
  });

  const balancesByCurrency: Record<
    string,
    {
      balances: Array<{
        userId: string;
        name: string;
        paidCents: number;
        owedCents: number;
        netCents: number;
      }>;
      settlements: Array<{
        fromUserId: string;
        fromName: string;
        toUserId: string;
        toName: string;
        amountCents: number;
      }>;
    }
  > = {};

  for (const [currency, curExpenses] of Array.from(expensesByCurrency.entries()).sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    const userStats = new Map<
      string,
      { userId: string; name: string; paidCents: number; owedCents: number; netCents: number }
    >();

    const ensureUser = (uid: string) => {
      let entry = userStats.get(uid);
      if (!entry) {
        entry = {
          userId: uid,
          name: userNameById.get(uid) ?? "Unknown",
          paidCents: 0,
          owedCents: 0,
          netCents: 0,
        };
        userStats.set(uid, entry);
      }
      return entry;
    };

    for (const m of memberRows) {
      ensureUser(m.userId);
    }

    for (const exp of curExpenses) {
      const payer = ensureUser(exp.paidByUserId);
      payer.paidCents += exp.amountCents;

      const expSplits = splitsByExpense.get(exp.id) ?? [];
      for (const s of expSplits) {
        const participant = ensureUser(s.userId);
        participant.owedCents += s.amountCents;

        if (!s.settled && s.userId !== exp.paidByUserId) {
          payer.netCents += s.amountCents;
          participant.netCents -= s.amountCents;
        }
      }
    }

    const balances = Array.from(userStats.values()).sort((a, b) => {
      if (b.netCents !== a.netCents) return b.netCents - a.netCents;
      return a.userId.localeCompare(b.userId);
    });

    const creditors = balances
      .filter((b) => b.netCents > 0)
      .map((b) => ({ userId: b.userId, name: b.name, remaining: b.netCents }))
      .sort((a, b) => {
        if (b.remaining !== a.remaining) return b.remaining - a.remaining;
        return a.userId.localeCompare(b.userId);
      });

    const debtors = balances
      .filter((b) => b.netCents < 0)
      .map((b) => ({ userId: b.userId, name: b.name, remaining: -b.netCents }))
      .sort((a, b) => {
        if (b.remaining !== a.remaining) return b.remaining - a.remaining;
        return a.userId.localeCompare(b.userId);
      });

    const settlements: Array<{
      fromUserId: string;
      fromName: string;
      toUserId: string;
      toName: string;
      amountCents: number;
    }> = [];

    let di = 0;
    let ci = 0;
    while (di < debtors.length && ci < creditors.length) {
      const debtor = debtors[di]!;
      const creditor = creditors[ci]!;
      const transfer = Math.min(debtor.remaining, creditor.remaining);
      if (transfer > 0) {
        settlements.push({
          fromUserId: debtor.userId,
          fromName: debtor.name,
          toUserId: creditor.userId,
          toName: creditor.name,
          amountCents: transfer,
        });
        debtor.remaining -= transfer;
        creditor.remaining -= transfer;
      }
      if (debtor.remaining === 0) di += 1;
      if (creditor.remaining === 0) ci += 1;
    }

    balancesByCurrency[currency] = {
      balances,
      settlements,
    };
  }

  return {
    totalsByCurrency,
    totalsByCategory,
    tripBudget: {
      budgetCents: trip.budgetCents,
      currency: trip.currency,
      spentInTripCurrencyCents,
      remainingCents:
        trip.budgetCents !== null ? trip.budgetCents - spentInTripCurrencyCents : null,
    },
    balancesByCurrency,
  };
}
