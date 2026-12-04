import { afterEach, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { bookings, stops, tripDays, tripMembers } from "../src/db/schema";
import { createTestContext, type TestContext } from "./helpers";

const contexts: TestContext[] = [];

function createWalletTestContext(env?: Record<string, string | undefined>): TestContext {
  const ctx = createTestContext({
    env,
  });
  contexts.push(ctx);
  return ctx;
}

afterEach(() => {
  while (contexts.length > 0) {
    contexts.pop()?.close();
  }
});

describe("OpenAPI document with wallet modules", () => {
  test("GET /openapi.json succeeds and includes all wallet routes", async () => {
    const ctx = createWalletTestContext();
    const res = await ctx.app.request("/openapi.json");
    expect(res.status).toBe(200);

    const doc = (await res.json()) as {
      openapi: string;
      paths: Record<string, Record<string, unknown>>;
    };
    expect(doc.openapi).toBe("3.1.0");

    const expectedPaths = [
      "/api/v1/trips/{tripId}/bookings",
      "/api/v1/trips/{tripId}/bookings/{bookingId}",
      "/api/v1/trips/{tripId}/expenses",
      "/api/v1/trips/{tripId}/expenses/summary",
      "/api/v1/trips/{tripId}/expenses/{expenseId}",
      "/api/v1/trips/{tripId}/expenses/{expenseId}/splits/{splitId}",
      "/api/v1/trips/{tripId}/checklists",
      "/api/v1/trips/{tripId}/checklists/{checklistId}",
      "/api/v1/trips/{tripId}/checklists/{checklistId}/items",
      "/api/v1/trips/{tripId}/checklists/{checklistId}/items/{itemId}",
      "/api/v1/trips/{tripId}/checklists/{checklistId}/items/reorder",
      "/api/v1/trips/{tripId}/attachments",
      "/api/v1/trips/{tripId}/attachments/{attachmentId}/download",
      "/api/v1/trips/{tripId}/attachments/{attachmentId}",
    ];

    for (const p of expectedPaths) {
      expect(doc.paths[p]).toBeDefined();
    }
  });
});

describe("Bookings Wallet module", () => {
  test("encrypts confirmationCode at rest, decrypts in responses, and supports filtering/update/delete", async () => {
    const ctx = createWalletTestContext();
    const owner = await ctx.registerUser({ name: "Alice" });
    const viewer = await ctx.registerUser({ name: "Bob" });
    const trip = await ctx.createSampleTrip(owner.user.id);

    const now = new Date().toISOString();
    await ctx.db.insert(tripMembers).values({
      id: randomUUID(),
      tripId: trip.id,
      userId: viewer.user.id,
      role: "viewer",
      joinedAt: now,
    });

    const day1Id = randomUUID();
    const day2Id = randomUUID();
    await ctx.db.insert(tripDays).values([
      {
        id: day1Id,
        tripId: trip.id,
        dayIndex: 1,
        date: "2026-10-10",
        title: "Arrival",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: day2Id,
        tripId: trip.id,
        dayIndex: 2,
        date: "2026-10-11",
        title: "City Walk",
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const events: Array<{ type: string; payload: unknown }> = [];
    ctx.realtime.join(
      trip.id,
      "client-1",
      { id: owner.user.id, name: owner.user.name },
      {
        send: (raw) => {
          const parsed = JSON.parse(raw) as { type: string; payload: unknown };
          if (parsed.type.startsWith("booking.")) events.push(parsed);
        },
      },
    );

    // Viewer cannot create a booking
    const forbiddenRes = await ctx.app.request(`/api/v1/trips/${trip.id}/bookings`, {
      method: "POST",
      headers: ctx.authHeaders(viewer.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        type: "flight",
        title: "Unauthorized flight",
      }),
    });
    expect(forbiddenRes.status).toBe(403);

    // Owner creates flight booking with confirmation code
    const createRes = await ctx.app.request(`/api/v1/trips/${trip.id}/bookings`, {
      method: "POST",
      headers: ctx.authHeaders(owner.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        dayId: day2Id,
        type: "flight",
        title: "TAP Air Portugal TP204",
        provider: "TAP",
        confirmationCode: "PNR-9X42Q",
        startsAt: "2026-10-11T09:00:00Z",
        priceCents: 42000,
        currency: "eur",
        metadata: { seat: "14A", terminal: "1" },
      }),
    });
    expect(createRes.status).toBe(201);
    const createdBody = (await createRes.json()) as {
      booking: Record<string, unknown>;
    };
    const bookingId = createdBody.booking.id as string;
    expect(createdBody.booking.confirmationCode).toBe("PNR-9X42Q");
    expect(createdBody.booking.currency).toBe("EUR");
    expect(createdBody.booking.metadata).toEqual({ seat: "14A", terminal: "1" });
    expect("confirmationCodeEncrypted" in createdBody.booking).toBe(false);

    // Verify encrypted at rest in SQLite
    const rawRows = await ctx.db.select().from(bookings).where(eq(bookings.id, bookingId));
    expect(rawRows[0]?.confirmationCodeEncrypted).toBeDefined();
    expect(rawRows[0]?.confirmationCodeEncrypted?.startsWith("v1:")).toBe(true);
    expect(rawRows[0]?.confirmationCodeEncrypted).not.toContain("PNR-9X42Q");

    // Create earlier hotel booking on day1
    const hotelRes = await ctx.app.request(`/api/v1/trips/${trip.id}/bookings`, {
      method: "POST",
      headers: ctx.authHeaders(owner.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        dayId: day1Id,
        type: "hotel",
        title: "Hotel Chiado",
        confirmationCode: "HTL-111",
        startsAt: "2026-10-10T15:00:00Z",
      }),
    });
    expect(hotelRes.status).toBe(201);

    // Viewer can list & filter bookings ordered by startsAt
    const listRes = await ctx.app.request(`/api/v1/trips/${trip.id}/bookings`, {
      headers: ctx.authHeaders(viewer.accessToken),
    });
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      bookings: Array<{ id: string; title: string; confirmationCode: string | null }>;
    };
    expect(listBody.bookings.map((b) => b.title)).toEqual([
      "Hotel Chiado",
      "TAP Air Portugal TP204",
    ]);
    expect(listBody.bookings[1]?.confirmationCode).toBe("PNR-9X42Q");

    const filterRes = await ctx.app.request(
      `/api/v1/trips/${trip.id}/bookings?type=flight&dayId=${day2Id}`,
      { headers: ctx.authHeaders(viewer.accessToken) },
    );
    expect(filterRes.status).toBe(200);
    const filterBody = (await filterRes.json()) as { bookings: Array<{ id: string }> };
    expect(filterBody.bookings).toHaveLength(1);
    expect(filterBody.bookings[0]?.id).toBe(bookingId);

    // Update confirmation code and then clear with null
    const patchRes = await ctx.app.request(`/api/v1/trips/${trip.id}/bookings/${bookingId}`, {
      method: "PATCH",
      headers: ctx.authHeaders(owner.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ confirmationCode: "PNR-NEW99" }),
    });
    expect(patchRes.status).toBe(200);
    const patched = (await patchRes.json()) as { booking: { confirmationCode: string | null } };
    expect(patched.booking.confirmationCode).toBe("PNR-NEW99");

    const rawAfterPatch = await ctx.db.select().from(bookings).where(eq(bookings.id, bookingId));
    expect(rawAfterPatch[0]?.confirmationCodeEncrypted?.startsWith("v1:")).toBe(true);
    expect(rawAfterPatch[0]?.confirmationCodeEncrypted).not.toContain("PNR-NEW99");

    const clearRes = await ctx.app.request(`/api/v1/trips/${trip.id}/bookings/${bookingId}`, {
      method: "PATCH",
      headers: ctx.authHeaders(owner.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ confirmationCode: null }),
    });
    expect(clearRes.status).toBe(200);
    const cleared = (await clearRes.json()) as { booking: { confirmationCode: string | null } };
    expect(cleared.booking.confirmationCode).toBeNull();

    const rawAfterClear = await ctx.db.select().from(bookings).where(eq(bookings.id, bookingId));
    expect(rawAfterClear[0]?.confirmationCodeEncrypted).toBeNull();

    // Soft-delete booking
    const delRes = await ctx.app.request(`/api/v1/trips/${trip.id}/bookings/${bookingId}`, {
      method: "DELETE",
      headers: ctx.authHeaders(owner.accessToken),
    });
    expect(delRes.status).toBe(200);

    const getDeletedRes = await ctx.app.request(`/api/v1/trips/${trip.id}/bookings/${bookingId}`, {
      headers: ctx.authHeaders(owner.accessToken),
    });
    expect(getDeletedRes.status).toBe(404);

    expect(events.map((e) => e.type)).toEqual([
      "booking.created",
      "booking.created",
      "booking.updated",
      "booking.updated",
      "booking.deleted",
    ]);
  });

  test("prevents cross-trip IDOR on bookings and referenced dayId/stopId", async () => {
    const ctx = createWalletTestContext();
    const userA = await ctx.registerUser();
    const userB = await ctx.registerUser();
    const tripA = await ctx.createSampleTrip(userA.user.id);
    const tripB = await ctx.createSampleTrip(userB.user.id);

    const now = new Date().toISOString();
    const dayBId = randomUUID();
    await ctx.db.insert(tripDays).values({
      id: dayBId,
      tripId: tripB.id,
      dayIndex: 1,
      createdAt: now,
      updatedAt: now,
    });

    // Cannot create booking in Trip A referencing Day from Trip B
    const badRefRes = await ctx.app.request(`/api/v1/trips/${tripA.id}/bookings`, {
      method: "POST",
      headers: ctx.authHeaders(userA.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        dayId: dayBId,
        type: "hotel",
        title: "Cross-trip day ref",
      }),
    });
    expect(badRefRes.status).toBe(400);

    // Create booking in Trip B
    const createBRes = await ctx.app.request(`/api/v1/trips/${tripB.id}/bookings`, {
      method: "POST",
      headers: ctx.authHeaders(userB.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        type: "ticket",
        title: "Museum Pass",
        confirmationCode: "SECRET-B",
      }),
    });
    expect(createBRes.status).toBe(201);
    const bookingBId = ((await createBRes.json()) as { booking: { id: string } }).booking.id;

    // User A tries to read/patch/delete Trip B's booking via Trip A's URL
    const getIdor = await ctx.app.request(`/api/v1/trips/${tripA.id}/bookings/${bookingBId}`, {
      headers: ctx.authHeaders(userA.accessToken),
    });
    expect(getIdor.status).toBe(404);

    const patchIdor = await ctx.app.request(`/api/v1/trips/${tripA.id}/bookings/${bookingBId}`, {
      method: "PATCH",
      headers: ctx.authHeaders(userA.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ title: "Hijacked" }),
    });
    expect(patchIdor.status).toBe(404);

    const delIdor = await ctx.app.request(`/api/v1/trips/${tripA.id}/bookings/${bookingBId}`, {
      method: "DELETE",
      headers: ctx.authHeaders(userA.accessToken),
    });
    expect(delIdor.status).toBe(404);
  });
});

describe("Expenses & Splitting module", () => {
  test("computes deterministic equal penny remainders, validates exact splits, settles splits, and simplifies debts", async () => {
    const ctx = createWalletTestContext();
    const alice = await ctx.registerUser({ name: "Alice" });
    const bob = await ctx.registerUser({ name: "Bob" });
    const carol = await ctx.registerUser({ name: "Carol" });
    const outsider = await ctx.registerUser({ name: "Outsider" });

    const trip = await ctx.createSampleTrip(alice.user.id, {
      currency: "EUR",
      budgetCents: 10000,
    });

    const now = new Date().toISOString();
    await ctx.db.insert(tripMembers).values([
      { id: randomUUID(), tripId: trip.id, userId: bob.user.id, role: "editor", joinedAt: now },
      { id: randomUUID(), tripId: trip.id, userId: carol.user.id, role: "editor", joinedAt: now },
    ]);

    // 1. Equal split: 1000 cents across [Alice, Bob, Carol] -> 334, 333, 333
    const eqRes = await ctx.app.request(`/api/v1/trips/${trip.id}/expenses`, {
      method: "POST",
      headers: ctx.authHeaders(alice.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        paidByUserId: alice.user.id,
        title: "Dinner in Alfama",
        category: "food",
        amountCents: 1000,
        currency: "EUR",
        splitType: "equal",
        participantUserIds: [alice.user.id, bob.user.id, carol.user.id],
      }),
    });
    expect(eqRes.status).toBe(201);
    const eqBody = (await eqRes.json()) as {
      expense: {
        id: string;
        splits: Array<{ id: string; userId: string; amountCents: number; settled: boolean }>;
      };
    };
    expect(eqBody.expense.splits.map((s) => s.amountCents)).toEqual([334, 333, 333]);
    expect(eqBody.expense.splits.reduce((a, b) => a + b.amountCents, 0)).toBe(1000);

    // 2. Exact split validation mismatch -> 400
    const badExactRes = await ctx.app.request(`/api/v1/trips/${trip.id}/expenses`, {
      method: "POST",
      headers: ctx.authHeaders(alice.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        paidByUserId: bob.user.id,
        title: "Mismatch",
        category: "transit",
        amountCents: 500,
        splitType: "exact",
        splits: [
          { userId: alice.user.id, amountCents: 200 },
          { userId: bob.user.id, amountCents: 200 },
        ],
      }),
    });
    expect(badExactRes.status).toBe(400);

    // Outsider in splits -> 400
    const outsiderRes = await ctx.app.request(`/api/v1/trips/${trip.id}/expenses`, {
      method: "POST",
      headers: ctx.authHeaders(alice.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        paidByUserId: alice.user.id,
        title: "Invalid member",
        category: "other",
        amountCents: 500,
        splitType: "equal",
        participantUserIds: [alice.user.id, outsider.user.id],
      }),
    });
    expect(outsiderRes.status).toBe(400);

    // 3. Valid exact split paid by Bob (Carol owes Bob 600, Bob's share 0)
    // Now Alice is owed 333 by Bob and 333 by Carol.
    // Bob is owed 600 by Carol.
    // Net balances in EUR:
    // Alice: +666
    // Bob: -333 + 600 = +267
    // Carol: -333 - 600 = -933
    // Greedy settlements: Carol -> Alice 666, Carol -> Bob 267 (2 transfers instead of 3!)
    const exactRes = await ctx.app.request(`/api/v1/trips/${trip.id}/expenses`, {
      method: "POST",
      headers: ctx.authHeaders(bob.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        paidByUserId: bob.user.id,
        title: "Tram Passes",
        category: "transit",
        amountCents: 600,
        currency: "EUR",
        splitType: "exact",
        splits: [{ userId: carol.user.id, amountCents: 600 }],
      }),
    });
    expect(exactRes.status).toBe(201);

    // 4. Personal (splitType: "none") expense in USD
    const noneRes = await ctx.app.request(`/api/v1/trips/${trip.id}/expenses`, {
      method: "POST",
      headers: ctx.authHeaders(carol.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        paidByUserId: carol.user.id,
        title: "Airport Coffee",
        category: "food",
        amountCents: 450,
        currency: "USD",
        splitType: "none",
      }),
    });
    expect(noneRes.status).toBe(201);
    const noneBody = (await noneRes.json()) as { expense: { splits: unknown[] } };
    expect(noneBody.expense.splits).toEqual([]);

    // Check summary before settling
    const sumRes1 = await ctx.app.request(`/api/v1/trips/${trip.id}/expenses/summary`, {
      headers: ctx.authHeaders(alice.accessToken),
    });
    expect(sumRes1.status).toBe(200);
    const sum1 = (await sumRes1.json()) as {
      totalsByCurrency: Record<string, number>;
      totalsByCategory: Array<{
        category: string;
        currency: string;
        totalCents: number;
        count: number;
      }>;
      tripBudget: {
        budgetCents: number | null;
        currency: string;
        spentInTripCurrencyCents: number;
        remainingCents: number | null;
      };
      balancesByCurrency: Record<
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
      >;
    };

    expect(sum1.totalsByCurrency).toEqual({ EUR: 1600, USD: 450 });
    expect(sum1.tripBudget).toEqual({
      budgetCents: 10000,
      currency: "EUR",
      spentInTripCurrencyCents: 1600,
      remainingCents: 8400,
    });
    expect(sum1.totalsByCategory).toEqual([
      { category: "food", currency: "EUR", totalCents: 1000, count: 1 },
      { category: "transit", currency: "EUR", totalCents: 600, count: 1 },
      { category: "food", currency: "USD", totalCents: 450, count: 1 },
    ]);

    const eurBalances = sum1.balancesByCurrency.EUR!;
    const netByUser = Object.fromEntries(eurBalances.balances.map((b) => [b.userId, b.netCents]));
    expect(netByUser[alice.user.id]).toBe(666);
    expect(netByUser[bob.user.id]).toBe(267);
    expect(netByUser[carol.user.id]).toBe(-933);

    expect(eurBalances.settlements).toEqual([
      {
        fromUserId: carol.user.id,
        fromName: "Carol",
        toUserId: alice.user.id,
        toName: "Alice",
        amountCents: 666,
      },
      {
        fromUserId: carol.user.id,
        fromName: "Carol",
        toUserId: bob.user.id,
        toName: "Bob",
        amountCents: 267,
      },
    ]);

    // 5. Settle Bob's 333 split on Alice's dinner -> Bob's debt to Alice is excluded!
    const bobSplit = eqBody.expense.splits.find((s) => s.userId === bob.user.id)!;
    const settleRes = await ctx.app.request(
      `/api/v1/trips/${trip.id}/expenses/${eqBody.expense.id}/splits/${bobSplit.id}`,
      {
        method: "PATCH",
        headers: ctx.authHeaders(bob.accessToken, { "Content-Type": "application/json" }),
        body: JSON.stringify({ settled: true }),
      },
    );
    expect(settleRes.status).toBe(200);
    const settledBody = (await settleRes.json()) as {
      split: { settled: boolean; settledAt: string | null };
    };
    expect(settledBody.split.settled).toBe(true);
    expect(settledBody.split.settledAt).not.toBeNull();

    const sumRes2 = await ctx.app.request(`/api/v1/trips/${trip.id}/expenses/summary`, {
      headers: ctx.authHeaders(alice.accessToken),
    });
    expect(sumRes2.status).toBe(200);
    const sum2 = (await sumRes2.json()) as typeof sum1;
    const eur2 = sum2.balancesByCurrency.EUR!;
    const net2ByUser = Object.fromEntries(eur2.balances.map((b) => [b.userId, b.netCents]));
    expect(net2ByUser[alice.user.id]).toBe(333);
    expect(net2ByUser[bob.user.id]).toBe(600);
    expect(net2ByUser[carol.user.id]).toBe(-933);
    expect(eur2.settlements).toEqual([
      {
        fromUserId: carol.user.id,
        fromName: "Carol",
        toUserId: bob.user.id,
        toName: "Bob",
        amountCents: 600,
      },
      {
        fromUserId: carol.user.id,
        fromName: "Carol",
        toUserId: alice.user.id,
        toName: "Alice",
        amountCents: 333,
      },
    ]);

    // 6. PATCH expense recomputing splits inside transaction
    const updateRes = await ctx.app.request(
      `/api/v1/trips/${trip.id}/expenses/${eqBody.expense.id}`,
      {
        method: "PATCH",
        headers: ctx.authHeaders(alice.accessToken, { "Content-Type": "application/json" }),
        body: JSON.stringify({
          amountCents: 900,
          participantUserIds: [alice.user.id, bob.user.id, carol.user.id],
        }),
      },
    );
    expect(updateRes.status).toBe(200);
    const updatedExp = (await updateRes.json()) as {
      expense: { amountCents: number; splits: Array<{ amountCents: number }> };
    };
    expect(updatedExp.expense.amountCents).toBe(900);
    expect(updatedExp.expense.splits.map((s) => s.amountCents)).toEqual([300, 300, 300]);

    // 7. Soft-delete removes from list and summary
    const delRes = await ctx.app.request(`/api/v1/trips/${trip.id}/expenses/${eqBody.expense.id}`, {
      method: "DELETE",
      headers: ctx.authHeaders(alice.accessToken),
    });
    expect(delRes.status).toBe(200);

    const listAfterDel = await ctx.app.request(`/api/v1/trips/${trip.id}/expenses`, {
      headers: ctx.authHeaders(alice.accessToken),
    });
    const listBody = (await listAfterDel.json()) as { expenses: Array<{ id: string }> };
    expect(listBody.expenses.some((e) => e.id === eqBody.expense.id)).toBe(false);
  });

  test("prevents cross-trip IDOR on expenses and splits", async () => {
    const ctx = createWalletTestContext();
    const userA = await ctx.registerUser();
    const userB = await ctx.registerUser();
    const tripA = await ctx.createSampleTrip(userA.user.id);
    const tripB = await ctx.createSampleTrip(userB.user.id);

    const createB = await ctx.app.request(`/api/v1/trips/${tripB.id}/expenses`, {
      method: "POST",
      headers: ctx.authHeaders(userB.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        title: "Trip B Expense",
        amountCents: 500,
        splitType: "equal",
      }),
    });
    expect(createB.status).toBe(201);
    const expB = (
      (await createB.json()) as {
        expense: { id: string; splits: Array<{ id: string }> };
      }
    ).expense;

    const patchIdor = await ctx.app.request(`/api/v1/trips/${tripA.id}/expenses/${expB.id}`, {
      method: "PATCH",
      headers: ctx.authHeaders(userA.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ title: "Hijack" }),
    });
    expect(patchIdor.status).toBe(404);

    const splitIdor = await ctx.app.request(
      `/api/v1/trips/${tripA.id}/expenses/${expB.id}/splits/${expB.splits[0]!.id}`,
      {
        method: "PATCH",
        headers: ctx.authHeaders(userA.accessToken, { "Content-Type": "application/json" }),
        body: JSON.stringify({ settled: true }),
      },
    );
    expect(splitIdor.status).toBe(404);
  });
});

describe("Checklists module", () => {
  test("isolates personal checklists even from trip editors, allows viewer personal lists, and reorders items", async () => {
    const ctx = createWalletTestContext();
    const userA = await ctx.registerUser({ name: "User A" });
    const userB = await ctx.registerUser({ name: "User B" });
    const viewer = await ctx.registerUser({ name: "Viewer C" });
    const outsider = await ctx.registerUser({ name: "Outsider" });

    const trip = await ctx.createSampleTrip(userA.user.id);
    const now = new Date().toISOString();
    await ctx.db.insert(tripMembers).values([
      { id: randomUUID(), tripId: trip.id, userId: userB.user.id, role: "editor", joinedAt: now },
      { id: randomUUID(), tripId: trip.id, userId: viewer.user.id, role: "viewer", joinedAt: now },
    ]);

    const events: Array<{ type: string; payload: unknown }> = [];
    ctx.realtime.join(
      trip.id,
      "client-1",
      { id: userA.user.id, name: userA.user.name },
      {
        send: (raw) => {
          const parsed = JSON.parse(raw) as { type: string; payload: unknown };
          if (parsed.type.startsWith("checklist.")) events.push(parsed);
        },
      },
    );

    // Viewer cannot create shared checklist (403)
    const viewerSharedRes = await ctx.app.request(`/api/v1/trips/${trip.id}/checklists`, {
      method: "POST",
      headers: ctx.authHeaders(viewer.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ title: "Shared list", isPersonal: false }),
    });
    expect(viewerSharedRes.status).toBe(403);

    // Viewer CAN create personal checklist (201)
    const viewerPersonalRes = await ctx.app.request(`/api/v1/trips/${trip.id}/checklists`, {
      method: "POST",
      headers: ctx.authHeaders(viewer.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ title: "Viewer Personal", kind: "packing", isPersonal: true }),
    });
    expect(viewerPersonalRes.status).toBe(201);

    // User A creates a personal checklist
    const personalARes = await ctx.app.request(`/api/v1/trips/${trip.id}/checklists`, {
      method: "POST",
      headers: ctx.authHeaders(userA.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ title: "User A Private Packing", kind: "packing", isPersonal: true }),
    });
    expect(personalARes.status).toBe(201);
    const personalAId = ((await personalARes.json()) as { checklist: { id: string } }).checklist.id;

    // Personal checklist creation should NOT emit realtime events
    expect(events).toHaveLength(0);

    // User A creates a shared checklist
    const sharedRes = await ctx.app.request(`/api/v1/trips/${trip.id}/checklists`, {
      method: "POST",
      headers: ctx.authHeaders(userA.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ title: "Group Gear", kind: "todo", isPersonal: false }),
    });
    expect(sharedRes.status).toBe(201);
    const sharedId = ((await sharedRes.json()) as { checklist: { id: string } }).checklist.id;
    expect(events.map((e) => e.type)).toEqual(["checklist.created"]);

    // User B (editor on same trip) lists checklists -> sees shared only, NOT User A's or Viewer's personal
    const listBRes = await ctx.app.request(`/api/v1/trips/${trip.id}/checklists`, {
      headers: ctx.authHeaders(userB.accessToken),
    });
    expect(listBRes.status).toBe(200);
    const listBBody = (await listBRes.json()) as {
      checklists: Array<{ id: string; title: string; isPersonal: boolean }>;
    };
    expect(listBBody.checklists.map((cl) => cl.id)).toEqual([sharedId]);

    // User B tries to PATCH, DELETE, or add item to User A's personal checklist -> 403 Forbidden
    const patchPersonalB = await ctx.app.request(
      `/api/v1/trips/${trip.id}/checklists/${personalAId}`,
      {
        method: "PATCH",
        headers: ctx.authHeaders(userB.accessToken, { "Content-Type": "application/json" }),
        body: JSON.stringify({ title: "Snooped" }),
      },
    );
    expect(patchPersonalB.status).toBe(403);

    const delPersonalB = await ctx.app.request(
      `/api/v1/trips/${trip.id}/checklists/${personalAId}`,
      {
        method: "DELETE",
        headers: ctx.authHeaders(userB.accessToken),
      },
    );
    expect(delPersonalB.status).toBe(403);

    const addItemPersonalB = await ctx.app.request(
      `/api/v1/trips/${trip.id}/checklists/${personalAId}/items`,
      {
        method: "POST",
        headers: ctx.authHeaders(userB.accessToken, { "Content-Type": "application/json" }),
        body: JSON.stringify({ label: "Sneaky item" }),
      },
    );
    expect(addItemPersonalB.status).toBe(403);

    // Assignee validation rejects non-member
    const badAssigneeRes = await ctx.app.request(
      `/api/v1/trips/${trip.id}/checklists/${sharedId}/items`,
      {
        method: "POST",
        headers: ctx.authHeaders(userA.accessToken, { "Content-Type": "application/json" }),
        body: JSON.stringify({ label: "Plug adapter", assigneeUserId: outsider.user.id }),
      },
    );
    expect(badAssigneeRes.status).toBe(400);

    // Add 3 items to shared checklist and reorder
    const itemIds: string[] = [];
    for (const label of ["First", "Second", "Third"]) {
      const itemRes = await ctx.app.request(
        `/api/v1/trips/${trip.id}/checklists/${sharedId}/items`,
        {
          method: "POST",
          headers: ctx.authHeaders(userB.accessToken, { "Content-Type": "application/json" }),
          body: JSON.stringify({ label, assigneeUserId: userB.user.id }),
        },
      );
      expect(itemRes.status).toBe(201);
      itemIds.push(((await itemRes.json()) as { item: { id: string } }).item.id);
    }

    const reorderRes = await ctx.app.request(
      `/api/v1/trips/${trip.id}/checklists/${sharedId}/items/reorder`,
      {
        method: "POST",
        headers: ctx.authHeaders(userA.accessToken, { "Content-Type": "application/json" }),
        body: JSON.stringify({ itemIds: [itemIds[2], itemIds[0], itemIds[1]] }),
      },
    );
    expect(reorderRes.status).toBe(200);
    const reordered = (await reorderRes.json()) as {
      items: Array<{ id: string; label: string; position: number }>;
    };
    expect(reordered.items.map((i) => i.label)).toEqual(["Third", "First", "Second"]);
    expect(reordered.items.map((i) => i.position)).toEqual([0, 1, 2]);

    // User A sees own personal checklist + shared checklist with reordered items
    const listARes = await ctx.app.request(`/api/v1/trips/${trip.id}/checklists`, {
      headers: ctx.authHeaders(userA.accessToken),
    });
    expect(listARes.status).toBe(200);
    const listABody = (await listARes.json()) as {
      checklists: Array<{ id: string; items: Array<{ label: string }> }>;
    };
    expect(listABody.checklists.map((c) => c.id)).toEqual([personalAId, sharedId]);
    expect(listABody.checklists[1]?.items.map((i) => i.label)).toEqual([
      "Third",
      "First",
      "Second",
    ]);
  });
});

describe("Attachments module", () => {
  test("uploads, sanitizes filename, downloads with nosniff, enforces MIME & size limits, and deletes from storage", async () => {
    const ctx = createWalletTestContext({ MAX_UPLOAD_MB: "0.001" }); // ~1048 bytes
    const owner = await ctx.registerUser({ name: "Owner" });
    const otherUser = await ctx.registerUser({ name: "Other" });
    const trip = await ctx.createSampleTrip(owner.user.id);
    const otherTrip = await ctx.createSampleTrip(otherUser.user.id);

    const now = new Date().toISOString();
    const stopId = randomUUID();
    await ctx.db.insert(stops).values({
      id: stopId,
      tripId: trip.id,
      name: "Belem Tower",
      createdAt: now,
      updatedAt: now,
    });

    const otherStopId = randomUUID();
    await ctx.db.insert(stops).values({
      id: otherStopId,
      tripId: otherTrip.id,
      name: "Other Stop",
      createdAt: now,
      updatedAt: now,
    });

    // 1. Disallowed MIME type -> 422
    const htmlForm = new FormData();
    htmlForm.append(
      "file",
      new File(["<script>alert(1)</script>"], "xss.html", { type: "text/html" }),
    );
    htmlForm.append("entityType", "trip");
    htmlForm.append("entityId", trip.id);
    const htmlRes = await ctx.app.request(`/api/v1/trips/${trip.id}/attachments`, {
      method: "POST",
      headers: ctx.authHeaders(owner.accessToken),
      body: htmlForm,
    });
    expect([400, 422]).toContain(htmlRes.status);

    const jsForm = new FormData();
    jsForm.append(
      "file",
      new File(["console.log(1)"], "bad.js", { type: "application/javascript" }),
    );
    jsForm.append("entityType", "trip");
    jsForm.append("entityId", trip.id);
    const jsRes = await ctx.app.request(`/api/v1/trips/${trip.id}/attachments`, {
      method: "POST",
      headers: ctx.authHeaders(owner.accessToken),
      body: jsForm,
    });
    expect([400, 422]).toContain(jsRes.status);

    // 2. Oversized file -> 413
    const bigBytes = new Uint8Array(2048);
    const bigForm = new FormData();
    bigForm.append("file", new File([bigBytes], "huge.png", { type: "image/png" }));
    bigForm.append("entityType", "trip");
    bigForm.append("entityId", trip.id);
    const bigRes = await ctx.app.request(`/api/v1/trips/${trip.id}/attachments`, {
      method: "POST",
      headers: ctx.authHeaders(owner.accessToken),
      body: bigForm,
    });
    expect(bigRes.status).toBe(413);

    // 3. Cross-trip entityId -> 404
    const idorForm = new FormData();
    idorForm.append("file", new File(["ok"], "note.txt", { type: "text/plain" }));
    idorForm.append("entityType", "stop");
    idorForm.append("entityId", otherStopId);
    const idorUploadRes = await ctx.app.request(`/api/v1/trips/${trip.id}/attachments`, {
      method: "POST",
      headers: ctx.authHeaders(owner.accessToken),
      body: idorForm,
    });
    expect(idorUploadRes.status).toBe(404);

    // 4. Valid upload with unsafe filename characters -> sanitized and stored
    const payloadText = "Boarding pass: LIS -> OPO";
    const validForm = new FormData();
    validForm.append(
      "file",
      new File([payloadText], "../../my ticket;v1.pdf", { type: "application/pdf" }),
    );
    validForm.append("entityType", "stop");
    validForm.append("entityId", stopId);

    const uploadRes = await ctx.app.request(`/api/v1/trips/${trip.id}/attachments`, {
      method: "POST",
      headers: ctx.authHeaders(owner.accessToken),
      body: validForm,
    });
    expect(uploadRes.status).toBe(201);
    const uploadBody = (await uploadRes.json()) as {
      attachment: {
        id: string;
        filename: string;
        mimeType: string;
        sizeBytes: number;
        entityType: string;
        entityId: string;
      };
    };
    const attId = uploadBody.attachment.id;
    expect(uploadBody.attachment.filename).toBe("my_ticket_v1.pdf");
    expect(uploadBody.attachment.mimeType).toBe("application/pdf");
    expect(uploadBody.attachment.sizeBytes).toBe(payloadText.length);

    const expectedStorageKey = `trips/${trip.id}/${attId}-${uploadBody.attachment.filename}`;
    expect(ctx.storage.has(expectedStorageKey)).toBe(true);

    // 5. List attachments filtered by entityType & entityId
    const listRes = await ctx.app.request(
      `/api/v1/trips/${trip.id}/attachments?entityType=stop&entityId=${stopId}`,
      { headers: ctx.authHeaders(owner.accessToken) },
    );
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { attachments: Array<{ id: string }> };
    expect(listBody.attachments.map((a) => a.id)).toEqual([attId]);

    // 6. Download returns binary bytes + nosniff + Content-Disposition
    const downloadRes = await ctx.app.request(
      `/api/v1/trips/${trip.id}/attachments/${attId}/download`,
      { headers: ctx.authHeaders(owner.accessToken) },
    );
    expect(downloadRes.status).toBe(200);
    expect(downloadRes.headers.get("content-type")).toBe("application/pdf");
    expect(downloadRes.headers.get("x-content-type-options")).toBe("nosniff");
    expect(downloadRes.headers.get("content-disposition")).toBe(
      `attachment; filename="${uploadBody.attachment.filename}"`,
    );
    expect(await downloadRes.text()).toBe(payloadText);

    // 7. Cross-trip IDOR on download/delete -> 404
    const idorDownload = await ctx.app.request(
      `/api/v1/trips/${otherTrip.id}/attachments/${attId}/download`,
      { headers: ctx.authHeaders(otherUser.accessToken) },
    );
    expect(idorDownload.status).toBe(404);

    // 8. Delete soft-deletes DB row and removes object from MemoryStorageDriver
    const delRes = await ctx.app.request(`/api/v1/trips/${trip.id}/attachments/${attId}`, {
      method: "DELETE",
      headers: ctx.authHeaders(owner.accessToken),
    });
    expect(delRes.status).toBe(200);
    expect(ctx.storage.has(expectedStorageKey)).toBe(false);

    const downloadAfterDel = await ctx.app.request(
      `/api/v1/trips/${trip.id}/attachments/${attId}/download`,
      { headers: ctx.authHeaders(owner.accessToken) },
    );
    expect(downloadAfterDel.status).toBe(404);
  });
});
