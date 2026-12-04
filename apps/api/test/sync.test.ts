import { afterEach, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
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
} from "../src/db/schema";
import { encryptSecret } from "../src/lib/crypto";
import type { RealtimeSocket } from "../src/realtime/hub";
import { createTestContext, type TestContext } from "./helpers";

const contexts: TestContext[] = [];

function makeContext(env?: Record<string, string | undefined>): TestContext {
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

describe("Trips, Collaborators, and Offline Delta Sync", () => {
  test("OpenAPI 3.1.0 document includes trips, collaborators, and sync routes", async () => {
    const ctx = makeContext();
    const res = await ctx.app.request("/openapi.json");
    expect(res.status).toBe(200);
    const doc = (await res.json()) as {
      openapi: string;
      paths: Record<string, unknown>;
    };
    expect(doc.openapi).toBe("3.1.0");
    expect(doc.paths["/api/v1/trips"]).toBeDefined();
    expect(doc.paths["/api/v1/trips/{tripId}/share"]).toBeDefined();
    expect(doc.paths["/api/v1/public/trips/{shareToken}"]).toBeDefined();
    expect(doc.paths["/api/v1/trips/{tripId}/export"]).toBeDefined();
    expect(doc.paths["/api/v1/trips/{tripId}/members"]).toBeDefined();
    expect(doc.paths["/api/v1/invites/{token}/accept"]).toBeDefined();
    expect(doc.paths["/api/v1/trips/{tripId}/sync"]).toBeDefined();
  });

  test("Trip CRUD, auto-day generation, filtering, archive, and deletion", async () => {
    const ctx = makeContext();
    const alice = await ctx.registerUser({ email: "alice@example.com", name: "Alice" });

    // Invalid date range (> 60 days)
    const tooLongRes = await ctx.app.request("/api/v1/trips", {
      method: "POST",
      headers: ctx.authHeaders(alice.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        title: "Too Long",
        startDate: "2026-01-01",
        endDate: "2026-04-01",
      }),
    });
    expect(tooLongRes.status).toBe(400);

    // Invalid date ordering
    const reversedRes = await ctx.app.request("/api/v1/trips", {
      method: "POST",
      headers: ctx.authHeaders(alice.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        title: "Reversed",
        startDate: "2026-05-10",
        endDate: "2026-05-01",
      }),
    });
    expect(reversedRes.status).toBe(400);

    // Create valid trip with 3 auto-generated days
    const createRes = await ctx.app.request("/api/v1/trips", {
      method: "POST",
      headers: ctx.authHeaders(alice.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        title: "Kyoto Spring",
        subtitle: "Temples and matcha",
        destination: "Kyoto, Japan",
        startDate: "2026-04-01",
        endDate: "2026-04-03",
        timezone: "Asia/Tokyo",
        currency: "JPY",
      }),
    });
    expect(createRes.status).toBe(201);
    const createdBody = (await createRes.json()) as { trip: { id: string; title: string } };
    const tripId = createdBody.trip.id;

    // Add 1 active stop and 1 soft-deleted stop
    const now = new Date().toISOString();
    await ctx.db.insert(stops).values([
      {
        id: randomUUID(),
        tripId,
        dayId: null,
        position: 0,
        name: "Fushimi Inari",
        category: "sight",
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
      {
        id: randomUUID(),
        tripId,
        dayId: null,
        position: 1,
        name: "Deleted Stop",
        category: "other",
        createdAt: now,
        updatedAt: now,
        deletedAt: now,
      },
    ]);

    // Get detail
    const detailRes = await ctx.app.request(`/api/v1/trips/${tripId}`, {
      headers: ctx.authHeaders(alice.accessToken),
    });
    expect(detailRes.status).toBe(200);
    const detail = (await detailRes.json()) as {
      trip: { id: string; title: string };
      counts: { dayCount: number; stopCount: number; bookingCount: number };
      members: Array<{ userId: string; email: string; role: string }>;
    };
    expect(detail.counts).toEqual({ dayCount: 3, stopCount: 1, bookingCount: 0 });
    expect(detail.members).toHaveLength(1);
    expect(detail.members[0]?.email).toBe("alice@example.com");

    // Realtime broadcast on PATCH + archive filter
    const receivedEvents: string[] = [];
    const mockSocket: RealtimeSocket = { send: (data) => receivedEvents.push(data) };
    ctx.realtime.join(tripId, "client-1", { id: alice.user.id, name: alice.user.name }, mockSocket);

    const patchRes = await ctx.app.request(`/api/v1/trips/${tripId}`, {
      method: "PATCH",
      headers: ctx.authHeaders(alice.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ title: "Kyoto Cherry Blossoms", archived: true }),
    });
    expect(patchRes.status).toBe(200);
    const patched = (await patchRes.json()) as {
      trip: { title: string; archivedAt: string | null };
    };
    expect(patched.trip.title).toBe("Kyoto Cherry Blossoms");
    expect(patched.trip.archivedAt).not.toBeNull();
    expect(receivedEvents.some((raw) => JSON.parse(raw).type === "trip.updated")).toBe(true);

    // Search and archived filtering
    const activeListRes = await ctx.app.request("/api/v1/trips?archived=false", {
      headers: ctx.authHeaders(alice.accessToken),
    });
    expect(activeListRes.status).toBe(200);
    expect(((await activeListRes.json()) as { trips: unknown[] }).trips).toHaveLength(0);

    const archivedSearchRes = await ctx.app.request("/api/v1/trips?archived=true&search=MATCHA", {
      headers: ctx.authHeaders(alice.accessToken),
    });
    expect(archivedSearchRes.status).toBe(200);
    const archivedList = (await archivedSearchRes.json()) as {
      trips: Array<{ id: string; role: string; dayCount: number; stopCount: number }>;
    };
    expect(archivedList.trips).toHaveLength(1);
    expect(archivedList.trips[0]?.role).toBe("owner");
    expect(archivedList.trips[0]?.dayCount).toBe(3);
    expect(archivedList.trips[0]?.stopCount).toBe(1);

    // Delete trip
    const deleteRes = await ctx.app.request(`/api/v1/trips/${tripId}`, {
      method: "DELETE",
      headers: ctx.authHeaders(alice.accessToken),
    });
    expect(deleteRes.status).toBe(200);

    const afterDeleteRes = await ctx.app.request(`/api/v1/trips/${tripId}`, {
      headers: ctx.authHeaders(alice.accessToken),
    });
    expect(afterDeleteRes.status).toBe(404);
  });

  test("Hosted mode enforces HOSTED_MAX_TRIPS_PER_USER on create and duplicate", async () => {
    const ctx = makeContext({
      DEPLOYMENT_MODE: "hosted",
      HOSTED_MAX_TRIPS_PER_USER: "2",
    });
    const user = await ctx.registerUser();

    const makeTrip = async (title: string) =>
      ctx.app.request("/api/v1/trips", {
        method: "POST",
        headers: ctx.authHeaders(user.accessToken, { "Content-Type": "application/json" }),
        body: JSON.stringify({ title }),
      });

    const res1 = await makeTrip("Trip 1");
    expect(res1.status).toBe(201);
    const trip1Id = ((await res1.json()) as { trip: { id: string } }).trip.id;

    const res2 = await makeTrip("Trip 2");
    expect(res2.status).toBe(201);

    const res3 = await makeTrip("Trip 3");
    expect(res3.status).toBe(403);

    const dupRes = await ctx.app.request(`/api/v1/trips/${trip1Id}/duplicate`, {
      method: "POST",
      headers: ctx.authHeaders(user.accessToken),
    });
    expect(dupRes.status).toBe(403);
  });

  test("Duplicate clones days, stops, and shared checklists while excluding deleted and personal items", async () => {
    const ctx = makeContext();
    const owner = await ctx.registerUser({ email: "owner@example.com" });
    const viewer = await ctx.registerUser({ email: "viewer@example.com" });
    const trip = await ctx.createSampleTrip(owner.user.id, {
      visibility: "public",
      shareToken: "public-tok-123",
    });

    const now = new Date().toISOString();
    await ctx.db.insert(tripMembers).values({
      id: randomUUID(),
      tripId: trip.id,
      userId: viewer.user.id,
      role: "viewer",
      joinedAt: now,
    });

    const day1Id = randomUUID();
    const deletedDayId = randomUUID();
    await ctx.db.insert(tripDays).values([
      {
        id: day1Id,
        tripId: trip.id,
        dayIndex: 0,
        date: "2026-10-10",
        title: "Day 1",
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
      {
        id: deletedDayId,
        tripId: trip.id,
        dayIndex: 1,
        date: "2026-10-11",
        title: "Deleted Day",
        createdAt: now,
        updatedAt: now,
        deletedAt: now,
      },
    ]);

    await ctx.db.insert(stops).values([
      {
        id: randomUUID(),
        tripId: trip.id,
        dayId: day1Id,
        position: 0,
        name: "Alfama Walk",
        category: "sight",
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
      {
        id: randomUUID(),
        tripId: trip.id,
        dayId: day1Id,
        position: 1,
        name: "Deleted Cafe",
        category: "cafe",
        createdAt: now,
        updatedAt: now,
        deletedAt: now,
      },
    ]);

    const sharedClId = randomUUID();
    const personalClId = randomUUID();
    await ctx.db.insert(checklists).values([
      {
        id: sharedClId,
        tripId: trip.id,
        title: "Shared Packing",
        kind: "packing",
        isPersonal: false,
        ownerId: owner.user.id,
        position: 0,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
      {
        id: personalClId,
        tripId: trip.id,
        title: "Owner Private Notes",
        kind: "todo",
        isPersonal: true,
        ownerId: owner.user.id,
        position: 1,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
    ]);

    await ctx.db.insert(checklistItems).values([
      {
        id: randomUUID(),
        checklistId: sharedClId,
        tripId: trip.id,
        label: "Sunscreen",
        checked: false,
        assigneeUserId: owner.user.id,
        position: 0,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
      {
        id: randomUUID(),
        checklistId: personalClId,
        tripId: trip.id,
        label: "Secret Gift",
        checked: false,
        assigneeUserId: null,
        position: 0,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
    ]);

    const dupRes = await ctx.app.request(`/api/v1/trips/${trip.id}/duplicate`, {
      method: "POST",
      headers: ctx.authHeaders(viewer.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ title: "Viewer's Lisbon" }),
    });
    expect(dupRes.status).toBe(201);
    const dupBody = (await dupRes.json()) as {
      trip: {
        id: string;
        ownerId: string;
        title: string;
        visibility: string;
        shareToken: string | null;
      };
    };
    expect(dupBody.trip.id).not.toBe(trip.id);
    expect(dupBody.trip.ownerId).toBe(viewer.user.id);
    expect(dupBody.trip.title).toBe("Viewer's Lisbon");
    expect(dupBody.trip.visibility).toBe("private");
    expect(dupBody.trip.shareToken).toBeNull();

    const clonedDays = await ctx.db
      .select()
      .from(tripDays)
      .where(eq(tripDays.tripId, dupBody.trip.id));
    expect(clonedDays).toHaveLength(1);
    expect(clonedDays[0]?.id).not.toBe(day1Id);

    const clonedStops = await ctx.db.select().from(stops).where(eq(stops.tripId, dupBody.trip.id));
    expect(clonedStops).toHaveLength(1);
    expect(clonedStops[0]?.dayId).toBe(clonedDays[0]?.id ?? null);

    const clonedChecklists = await ctx.db
      .select()
      .from(checklists)
      .where(eq(checklists.tripId, dupBody.trip.id));
    expect(clonedChecklists).toHaveLength(1);
    expect(clonedChecklists[0]?.title).toBe("Shared Packing");

    const clonedItems = await ctx.db
      .select()
      .from(checklistItems)
      .where(eq(checklistItems.tripId, dupBody.trip.id));
    expect(clonedItems).toHaveLength(1);
    expect(clonedItems[0]?.label).toBe("Sunscreen");
    expect(clonedItems[0]?.assigneeUserId).toBeNull();
  });

  test("Sharing, token rotation, public read-only endpoint, and private 404", async () => {
    const ctx = makeContext();
    const owner = await ctx.registerUser();
    const trip = await ctx.createSampleTrip(owner.user.id);
    const now = new Date().toISOString();

    const dayId = randomUUID();
    await ctx.db.insert(tripDays).values({
      id: dayId,
      tripId: trip.id,
      dayIndex: 0,
      date: "2026-10-10",
      title: "Arrival",
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    await ctx.db.insert(stops).values({
      id: randomUUID(),
      tripId: trip.id,
      dayId,
      position: 0,
      name: "Praça do Comércio",
      category: "sight",
      lat: 38.7075,
      lng: -9.1364,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    await ctx.db.insert(bookings).values({
      id: randomUUID(),
      tripId: trip.id,
      dayId,
      type: "hotel",
      title: "Private Hotel",
      confirmationCodeEncrypted: encryptSecret("SECRET-CONF", ctx.config.ENCRYPTION_KEY),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });

    // Enable link sharing
    const shareRes = await ctx.app.request(`/api/v1/trips/${trip.id}/share`, {
      method: "POST",
      headers: ctx.authHeaders(owner.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ visibility: "link" }),
    });
    expect(shareRes.status).toBe(200);
    const shareBody = (await shareRes.json()) as {
      trip: { visibility: string; shareToken: string | null };
    };
    expect(shareBody.trip.visibility).toBe("link");
    expect(shareBody.trip.shareToken).toBeTruthy();
    const token1 = shareBody.trip.shareToken!;

    // Public access succeeds without auth and omits sensitive fields
    const publicRes = await ctx.app.request(`/api/v1/public/trips/${token1}`);
    expect(publicRes.status).toBe(200);
    const publicBody = (await publicRes.json()) as {
      trip: Record<string, unknown>;
      days: unknown[];
      stops: unknown[];
      bookings?: unknown;
    };
    expect(publicBody.trip.ownerId).toBeUndefined();
    expect(publicBody.trip.shareToken).toBeUndefined();
    expect(publicBody.bookings).toBeUndefined();
    expect(publicBody.days).toHaveLength(1);
    expect(publicBody.stops).toHaveLength(1);

    // Rotate token
    const rotateRes = await ctx.app.request(`/api/v1/trips/${trip.id}/share`, {
      method: "POST",
      headers: ctx.authHeaders(owner.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ visibility: "public", rotateToken: true }),
    });
    expect(rotateRes.status).toBe(200);
    const token2 = ((await rotateRes.json()) as { trip: { shareToken: string } }).trip.shareToken;
    expect(token2).not.toBe(token1);

    const oldTokenRes = await ctx.app.request(`/api/v1/public/trips/${token1}`);
    expect(oldTokenRes.status).toBe(404);
    const newTokenRes = await ctx.app.request(`/api/v1/public/trips/${token2}`);
    expect(newTokenRes.status).toBe(200);

    // Revoke by setting visibility to private
    const revokeRes = await ctx.app.request(`/api/v1/trips/${trip.id}/share`, {
      method: "POST",
      headers: ctx.authHeaders(owner.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ visibility: "private" }),
    });
    expect(revokeRes.status).toBe(200);
    const revoked = (await revokeRes.json()) as { trip: { shareToken: string | null } };
    expect(revoked.trip.shareToken).toBeNull();

    const afterRevokeRes = await ctx.app.request(`/api/v1/public/trips/${token2}`);
    expect(afterRevokeRes.status).toBe(404);
  });

  test("JSON, ICS, and GPX exports include proper decryption and escaping", async () => {
    const ctx = makeContext();
    const owner = await ctx.registerUser({ email: "owner@example.com" });
    const other = await ctx.registerUser({ email: "other@example.com" });
    const trip = await ctx.createSampleTrip(owner.user.id, { title: "Alps, Rome; & More" });
    const now = new Date().toISOString();

    const day1Id = randomUUID();
    const day2Id = randomUUID();
    await ctx.db.insert(tripDays).values([
      {
        id: day2Id,
        tripId: trip.id,
        dayIndex: 1,
        date: "2026-10-11",
        title: "Day 2, Hills",
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
      {
        id: day1Id,
        tripId: trip.id,
        dayIndex: 0,
        date: "2026-10-10",
        title: "Day 1; Start",
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
    ]);

    await ctx.db.insert(stops).values([
      {
        id: randomUUID(),
        tripId: trip.id,
        dayId: day2Id,
        position: 0,
        name: "Stop <Two> & Co",
        category: "food",
        address: "Via Roma, 1; Rome",
        lat: 41.9028,
        lng: 12.4964,
        startTime: "12:30",
        durationMinutes: 90,
        notes: "Line 1\nLine 2",
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
      {
        id: randomUUID(),
        tripId: trip.id,
        dayId: day1Id,
        position: 0,
        name: "Stop One",
        category: "sight",
        lat: 46.5197,
        lng: 6.6323,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
      {
        id: randomUUID(),
        tripId: trip.id,
        dayId: day1Id,
        position: 1,
        name: "No Geo Stop",
        category: "other",
        lat: null,
        lng: null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
    ]);

    await ctx.db.insert(bookings).values({
      id: randomUUID(),
      tripId: trip.id,
      dayId: day1Id,
      type: "flight",
      title: "Flight LX100",
      provider: "Swiss",
      confirmationCodeEncrypted: encryptSecret("PNR-999", ctx.config.ENCRYPTION_KEY),
      startsAt: "2026-10-10T08:00:00.000Z",
      endsAt: "2026-10-10T10:00:00.000Z",
      locationName: "ZRH",
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });

    const expId = randomUUID();
    await ctx.db.insert(expenses).values({
      id: expId,
      tripId: trip.id,
      paidByUserId: owner.user.id,
      title: "Train Tickets",
      category: "transit",
      amountCents: 5000,
      currency: "EUR",
      splitType: "equal",
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    await ctx.db.insert(expenseSplits).values({
      id: randomUUID(),
      expenseId: expId,
      userId: owner.user.id,
      amountCents: 5000,
      settled: true,
      settledAt: now,
    });

    const otherPersonalClId = randomUUID();
    const ownerPersonalClId = randomUUID();
    await ctx.db.insert(checklists).values([
      {
        id: ownerPersonalClId,
        tripId: trip.id,
        title: "Owner Personal",
        kind: "packing",
        isPersonal: true,
        ownerId: owner.user.id,
        position: 0,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
      {
        id: otherPersonalClId,
        tripId: trip.id,
        title: "Other Personal",
        kind: "packing",
        isPersonal: true,
        ownerId: other.user.id,
        position: 1,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
    ]);

    // JSON export
    const jsonRes = await ctx.app.request(`/api/v1/trips/${trip.id}/export?format=json`, {
      headers: ctx.authHeaders(owner.accessToken),
    });
    expect(jsonRes.status).toBe(200);
    const jsonData = (await jsonRes.json()) as {
      bookings: Array<{ confirmationCode: string | null; confirmationCodeEncrypted?: string }>;
      expenses: unknown[];
      expenseSplits: unknown[];
      checklists: Array<{ title: string }>;
    };
    expect(jsonData.bookings).toHaveLength(1);
    expect(jsonData.bookings[0]?.confirmationCode).toBe("PNR-999");
    expect(jsonData.bookings[0]?.confirmationCodeEncrypted).toBeUndefined();
    expect(jsonData.expenses).toHaveLength(1);
    expect(jsonData.expenseSplits).toHaveLength(1);
    expect(jsonData.checklists.map((c) => c.title)).toEqual(["Owner Personal"]);

    // ICS export
    const icsRes = await ctx.app.request(`/api/v1/trips/${trip.id}/export?format=ics`, {
      headers: ctx.authHeaders(owner.accessToken),
    });
    expect(icsRes.status).toBe(200);
    expect(icsRes.headers.get("content-type")).toContain("text/calendar");
    expect(icsRes.headers.get("content-disposition")).toContain(".ics");
    const icsText = await icsRes.text();
    expect(icsText).toContain("BEGIN:VCALENDAR");
    expect(icsText).toContain("END:VCALENDAR");
    expect(icsText).toContain("SUMMARY:Day 1\\; Start");
    expect(icsText).toContain("LOCATION:Via Roma\\, 1\\; Rome");
    expect(icsText).toContain("DESCRIPTION:Line 1\\nLine 2");
    expect(icsText).toContain("Flight LX100 (Swiss)");

    // GPX export
    const gpxRes = await ctx.app.request(`/api/v1/trips/${trip.id}/export?format=gpx`, {
      headers: ctx.authHeaders(owner.accessToken),
    });
    expect(gpxRes.status).toBe(200);
    expect(gpxRes.headers.get("content-type")).toContain("application/gpx+xml");
    const gpxText = await gpxRes.text();
    expect(gpxText).toContain('<gpx version="1.1"');
    expect(gpxText).toContain("Stop &lt;Two&gt; &amp; Co");
    expect(gpxText).not.toContain("No Geo Stop");
    // Ordered by dayIndex (day1 Stop One before day2 Stop <Two>)
    expect(gpxText.indexOf("Stop One")).toBeLessThan(gpxText.indexOf("Stop &lt;Two&gt;"));
  });

  test("Collaborators: invites, email validation, role updates, sole owner protection, and cross-trip IDOR", async () => {
    const ctx = makeContext();
    const owner = await ctx.registerUser({ email: "owner@example.com", name: "Owner" });
    const bob = await ctx.registerUser({ email: "bob@example.com", name: "Bob" });
    const carol = await ctx.registerUser({ email: "carol@example.com", name: "Carol" });

    const tripA = await ctx.createSampleTrip(owner.user.id, { title: "Trip A" });
    const tripB = await ctx.createSampleTrip(owner.user.id, { title: "Trip B" });

    // Create email-restricted invite for Bob
    const invRes = await ctx.app.request(`/api/v1/trips/${tripA.id}/invites`, {
      method: "POST",
      headers: ctx.authHeaders(owner.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ email: "Bob@Example.com", role: "editor", expiresInHours: 48 }),
    });
    expect(invRes.status).toBe(201);
    const invBody = (await invRes.json()) as { invite: { id: string; token: string } };

    // Cross-trip IDOR check: cannot delete Trip A's invite via Trip B
    const idorDeleteRes = await ctx.app.request(
      `/api/v1/trips/${tripB.id}/invites/${invBody.invite.id}`,
      {
        method: "DELETE",
        headers: ctx.authHeaders(owner.accessToken),
      },
    );
    expect(idorDeleteRes.status).toBe(404);

    // Carol cannot accept Bob's email-restricted invite
    const carolAcceptRes = await ctx.app.request(`/api/v1/invites/${invBody.invite.token}/accept`, {
      method: "POST",
      headers: ctx.authHeaders(carol.accessToken),
    });
    expect(carolAcceptRes.status).toBe(403);

    // Bob accepts invite
    const bobAcceptRes = await ctx.app.request(`/api/v1/invites/${invBody.invite.token}/accept`, {
      method: "POST",
      headers: ctx.authHeaders(bob.accessToken),
    });
    expect(bobAcceptRes.status).toBe(200);
    expect(await bobAcceptRes.json()).toEqual({
      tripId: tripA.id,
      role: "editor",
      alreadyMember: false,
    });

    // Re-accepting returns 409
    const reacceptRes = await ctx.app.request(`/api/v1/invites/${invBody.invite.token}/accept`, {
      method: "POST",
      headers: ctx.authHeaders(bob.accessToken),
    });
    expect(reacceptRes.status).toBe(409);

    // Open invite accepted by someone already a member returns alreadyMember: true
    const openInvRes = await ctx.app.request(`/api/v1/trips/${tripA.id}/invites`, {
      method: "POST",
      headers: ctx.authHeaders(owner.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ role: "viewer" }),
    });
    expect(openInvRes.status).toBe(201);
    const openToken = ((await openInvRes.json()) as { invite: { token: string } }).invite.token;

    const bobRejoinRes = await ctx.app.request(`/api/v1/invites/${openToken}/accept`, {
      method: "POST",
      headers: ctx.authHeaders(bob.accessToken),
    });
    expect(bobRejoinRes.status).toBe(200);
    expect(await bobRejoinRes.json()).toEqual({
      tripId: tripA.id,
      role: "editor",
      alreadyMember: true,
    });

    // Sole owner cannot demote themselves or leave
    const demoteSoleRes = await ctx.app.request(
      `/api/v1/trips/${tripA.id}/members/${owner.user.id}`,
      {
        method: "PATCH",
        headers: ctx.authHeaders(owner.accessToken, { "Content-Type": "application/json" }),
        body: JSON.stringify({ role: "editor" }),
      },
    );
    expect(demoteSoleRes.status).toBe(409);

    const leaveSoleRes = await ctx.app.request(
      `/api/v1/trips/${tripA.id}/members/${owner.user.id}`,
      {
        method: "DELETE",
        headers: ctx.authHeaders(owner.accessToken),
      },
    );
    expect(leaveSoleRes.status).toBe(409);

    // Promote Bob to owner, then original owner can demote self to viewer
    const promoteBobRes = await ctx.app.request(
      `/api/v1/trips/${tripA.id}/members/${bob.user.id}`,
      {
        method: "PATCH",
        headers: ctx.authHeaders(owner.accessToken, { "Content-Type": "application/json" }),
        body: JSON.stringify({ role: "owner" }),
      },
    );
    expect(promoteBobRes.status).toBe(200);

    const demoteOwnerRes = await ctx.app.request(
      `/api/v1/trips/${tripA.id}/members/${owner.user.id}`,
      {
        method: "PATCH",
        headers: ctx.authHeaders(bob.accessToken, { "Content-Type": "application/json" }),
        body: JSON.stringify({ role: "viewer" }),
      },
    );
    expect(demoteOwnerRes.status).toBe(200);

    // Viewer cannot remove another member
    const viewerKickRes = await ctx.app.request(
      `/api/v1/trips/${tripA.id}/members/${bob.user.id}`,
      {
        method: "DELETE",
        headers: ctx.authHeaders(owner.accessToken),
      },
    );
    expect(viewerKickRes.status).toBe(403);

    // Viewer CAN self-leave
    const selfLeaveRes = await ctx.app.request(
      `/api/v1/trips/${tripA.id}/members/${owner.user.id}`,
      {
        method: "DELETE",
        headers: ctx.authHeaders(owner.accessToken),
      },
    );
    expect(selfLeaveRes.status).toBe(200);

    // List members confirms only Bob remains
    const listMembersRes = await ctx.app.request(`/api/v1/trips/${tripA.id}/members`, {
      headers: ctx.authHeaders(bob.accessToken),
    });
    expect(listMembersRes.status).toBe(200);
    const listBody = (await listMembersRes.json()) as {
      members: Array<{ userId: string; role: string }>;
    };
    expect(listBody.members).toHaveLength(1);
    expect(listBody.members[0]?.userId).toBe(bob.user.id);
  });

  test("Full and incremental delta sync with tombstones, decrypted bookings, and personal checklist isolation", async () => {
    const ctx = makeContext();
    const owner = await ctx.registerUser({ email: "owner@example.com" });
    const collaborator = await ctx.registerUser({ email: "collab@example.com" });
    const trip = await ctx.createSampleTrip(owner.user.id);

    const t0 = "2026-12-04T09:00:00.000Z";
    const t1 = "2026-12-04T10:00:00.000Z";
    const t2 = "2026-12-04T11:00:00.000Z";

    await ctx.db.insert(tripMembers).values({
      id: randomUUID(),
      tripId: trip.id,
      userId: collaborator.user.id,
      role: "editor",
      joinedAt: t0,
    });

    const dayId = randomUUID();
    const stopOldId = randomUUID();
    const stopDeletedId = randomUUID();
    const bookingId = randomUUID();
    const expenseNewId = randomUUID();
    const expenseOldId = randomUUID();
    const sharedClId = randomUUID();
    const ownerPersonalClId = randomUUID();
    const collabPersonalClId = randomUUID();
    const attachmentNewId = randomUUID();

    await ctx.db.insert(tripDays).values({
      id: dayId,
      tripId: trip.id,
      dayIndex: 0,
      date: "2026-10-10",
      title: "Day 1",
      createdAt: t0,
      updatedAt: t0,
      deletedAt: null,
    });

    await ctx.db.insert(stops).values([
      {
        id: stopOldId,
        tripId: trip.id,
        dayId,
        position: 0,
        name: "Old Unchanged Stop",
        category: "sight",
        createdAt: t0,
        updatedAt: t0,
        deletedAt: null,
      },
      {
        id: stopDeletedId,
        tripId: trip.id,
        dayId,
        position: 1,
        name: "Removed Stop",
        category: "food",
        createdAt: t0,
        updatedAt: t2,
        deletedAt: t2,
      },
    ]);

    await ctx.db.insert(bookings).values({
      id: bookingId,
      tripId: trip.id,
      dayId,
      type: "hotel",
      title: "Hotel Lisboa",
      confirmationCodeEncrypted: encryptSecret("CONF-XYZ-77", ctx.config.ENCRYPTION_KEY),
      metadataJson: '{"room":"204"}',
      createdAt: t0,
      updatedAt: t2,
      deletedAt: null,
    });

    await ctx.db.insert(expenses).values([
      {
        id: expenseOldId,
        tripId: trip.id,
        paidByUserId: owner.user.id,
        title: "Old Coffee",
        category: "food",
        amountCents: 400,
        currency: "EUR",
        splitType: "none",
        createdAt: t0,
        updatedAt: t0,
        deletedAt: null,
      },
      {
        id: expenseNewId,
        tripId: trip.id,
        paidByUserId: collaborator.user.id,
        title: "Dinner",
        category: "food",
        amountCents: 4000,
        currency: "EUR",
        splitType: "equal",
        createdAt: t2,
        updatedAt: t2,
        deletedAt: null,
      },
    ]);

    await ctx.db.insert(expenseSplits).values([
      {
        id: randomUUID(),
        expenseId: expenseOldId,
        userId: owner.user.id,
        amountCents: 400,
        settled: true,
        settledAt: t0,
      },
      {
        id: randomUUID(),
        expenseId: expenseNewId,
        userId: owner.user.id,
        amountCents: 2000,
        settled: false,
        settledAt: null,
      },
      {
        id: randomUUID(),
        expenseId: expenseNewId,
        userId: collaborator.user.id,
        amountCents: 2000,
        settled: true,
        settledAt: t2,
      },
    ]);

    await ctx.db.insert(checklists).values([
      {
        id: sharedClId,
        tripId: trip.id,
        title: "Shared Checklist",
        kind: "todo",
        isPersonal: false,
        ownerId: owner.user.id,
        position: 0,
        createdAt: t0,
        updatedAt: t0,
        deletedAt: null,
      },
      {
        id: ownerPersonalClId,
        tripId: trip.id,
        title: "Owner Secret List",
        kind: "packing",
        isPersonal: true,
        ownerId: owner.user.id,
        position: 1,
        createdAt: t0,
        updatedAt: t2,
        deletedAt: null,
      },
      {
        id: collabPersonalClId,
        tripId: trip.id,
        title: "Collab Secret List",
        kind: "packing",
        isPersonal: true,
        ownerId: collaborator.user.id,
        position: 2,
        createdAt: t0,
        updatedAt: t2,
        deletedAt: null,
      },
    ]);

    const ownerSecretItemId = randomUUID();
    const collabSecretDeletedItemId = randomUUID();
    await ctx.db.insert(checklistItems).values([
      {
        id: randomUUID(),
        checklistId: sharedClId,
        tripId: trip.id,
        label: "Passports",
        checked: true,
        position: 0,
        createdAt: t0,
        updatedAt: t0,
        deletedAt: null,
      },
      {
        id: ownerSecretItemId,
        checklistId: ownerPersonalClId,
        tripId: trip.id,
        label: "Owner Diary",
        checked: false,
        position: 0,
        createdAt: t0,
        updatedAt: t2,
        deletedAt: null,
      },
      {
        id: collabSecretDeletedItemId,
        checklistId: collabPersonalClId,
        tripId: trip.id,
        label: "Collab Deleted Item",
        checked: false,
        position: 0,
        createdAt: t0,
        updatedAt: t2,
        deletedAt: t2,
      },
    ]);

    await ctx.db.insert(attachments).values({
      id: attachmentNewId,
      tripId: trip.id,
      uploadedById: collaborator.user.id,
      entityType: "booking",
      entityId: bookingId,
      filename: "voucher.pdf",
      mimeType: "application/pdf",
      sizeBytes: 1024,
      storageKey: `trips/${trip.id}/voucher.pdf`,
      createdAt: t2,
      deletedAt: null,
    });

    // Invalid since rejected
    const badSinceRes = await ctx.app.request(`/api/v1/trips/${trip.id}/sync?since=not-a-date`, {
      headers: ctx.authHeaders(collaborator.accessToken),
    });
    expect(badSinceRes.status).toBe(400);

    // Full sync as collaborator
    const fullRes = await ctx.app.request(`/api/v1/trips/${trip.id}/sync`, {
      headers: ctx.authHeaders(collaborator.accessToken),
    });
    expect(fullRes.status).toBe(200);
    const full = (await fullRes.json()) as {
      isFullSync: boolean;
      days: unknown[];
      stops: Array<{ id: string }>;
      bookings: Array<{
        confirmationCode: string | null;
        confirmationCodeEncrypted?: string;
        metadata: Record<string, unknown>;
      }>;
      expenses: unknown[];
      expenseSplits: unknown[];
      checklists: Array<{ id: string; title: string }>;
      checklistItems: Array<{ id: string }>;
      attachments: Array<{ id: string }>;
      deleted: Record<string, string[]>;
    };
    expect(full.isFullSync).toBe(true);
    expect(full.days).toHaveLength(1);
    expect(full.stops.map((s) => s.id)).toEqual([stopOldId]);
    expect(full.bookings).toHaveLength(1);
    expect(full.bookings[0]?.confirmationCode).toBe("CONF-XYZ-77");
    expect(full.bookings[0]?.confirmationCodeEncrypted).toBeUndefined();
    expect(full.bookings[0]?.metadata).toEqual({ room: "204" });
    expect(full.expenses).toHaveLength(2);
    expect(full.expenseSplits).toHaveLength(3);
    // Collaborator sees shared + their own personal checklist, NOT owner's personal checklist
    expect(full.checklists.map((c) => c.title).sort()).toEqual([
      "Collab Secret List",
      "Shared Checklist",
    ]);
    expect(full.checklistItems.some((i) => i.id === ownerSecretItemId)).toBe(false);
    expect(full.attachments).toHaveLength(1);
    expect(full.deleted.stops).toEqual([]);

    // Delta sync since t1 as collaborator
    const deltaRes = await ctx.app.request(
      `/api/v1/trips/${trip.id}/sync?since=${encodeURIComponent(t1)}`,
      {
        headers: ctx.authHeaders(collaborator.accessToken),
      },
    );
    expect(deltaRes.status).toBe(200);
    const delta = (await deltaRes.json()) as {
      isFullSync: boolean;
      days: unknown[];
      stops: unknown[];
      bookings: Array<{ id: string; confirmationCode: string | null }>;
      expenses: Array<{ id: string }>;
      expenseSplits: Array<{ expenseId: string }>;
      checklists: Array<{ id: string }>;
      checklistItems: Array<{ id: string }>;
      attachments: Array<{ id: string }>;
      deleted: {
        stops: string[];
        checklistItems: string[];
      };
    };
    expect(delta.isFullSync).toBe(false);
    expect(delta.days).toHaveLength(0);
    expect(delta.stops).toHaveLength(0);
    expect(delta.bookings).toHaveLength(1);
    expect(delta.bookings[0]?.confirmationCode).toBe("CONF-XYZ-77");
    expect(delta.expenses.map((e) => e.id)).toEqual([expenseNewId]);
    expect(delta.expenseSplits).toHaveLength(2);
    expect(delta.expenseSplits.every((s) => s.expenseId === expenseNewId)).toBe(true);
    expect(delta.checklists.map((c) => c.id)).toEqual([collabPersonalClId]);
    expect(delta.checklistItems).toHaveLength(0);
    expect(delta.attachments.map((a) => a.id)).toEqual([attachmentNewId]);
    expect(delta.deleted.stops).toEqual([stopDeletedId]);
    expect(delta.deleted.checklistItems).toEqual([collabSecretDeletedItemId]);
  });
});
