import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { randomUUID } from "node:crypto";
import { tripMembers } from "../src/db/schema";
import { createTestContext, type TestContext } from "./helpers";

describe("Days and Stops modules", () => {
  let ctx: TestContext;

  beforeEach(() => {
    ctx = createTestContext();
  });

  afterEach(() => {
    ctx.close();
  });

  it("supports day CRUD, atomic reorder, and soft-delete moving stops to Unscheduled Inbox", async () => {
    const owner = await ctx.registerUser();
    const trip = await ctx.createSampleTrip(owner.user.id);
    const headers = ctx.authHeaders(owner.accessToken, { "Content-Type": "application/json" });

    const events: Array<{ type: string; payload: unknown }> = [];
    ctx.realtime.join(
      trip.id,
      "client-1",
      { id: owner.user.id, name: owner.user.name },
      {
        send(raw: string) {
          const parsed = JSON.parse(raw) as { type: string; payload: unknown };
          if (parsed.type !== "presence.state") {
            events.push({ type: parsed.type, payload: parsed.payload });
          }
        },
      },
    );

    // Empty initially
    const listEmptyRes = await ctx.app.request(`/api/v1/trips/${trip.id}/days`, {
      headers: ctx.authHeaders(owner.accessToken),
    });
    expect(listEmptyRes.status).toBe(200);
    expect(await listEmptyRes.json()).toEqual({ days: [] });

    // Create 3 days (dayIndex omitted -> 0, 1, 2)
    const createDay1 = await ctx.app.request(`/api/v1/trips/${trip.id}/days`, {
      method: "POST",
      headers,
      body: JSON.stringify({ date: "2026-10-10", title: "Arrival", color: "#2563eb" }),
    });
    expect(createDay1.status).toBe(201);
    const day1 = (
      (await createDay1.json()) as { day: { id: string; dayIndex: number; title: string } }
    ).day;
    expect(day1.dayIndex).toBe(0);
    expect(day1.title).toBe("Arrival");

    const createDay2 = await ctx.app.request(`/api/v1/trips/${trip.id}/days`, {
      method: "POST",
      headers,
      body: JSON.stringify({ date: "2026-10-11", title: "Alfama Walk" }),
    });
    expect(createDay2.status).toBe(201);
    const day2 = ((await createDay2.json()) as { day: { id: string; dayIndex: number } }).day;
    expect(day2.dayIndex).toBe(1);

    const createDay3 = await ctx.app.request(`/api/v1/trips/${trip.id}/days`, {
      method: "POST",
      headers,
      body: JSON.stringify({ date: "2026-10-12", title: "Sintra" }),
    });
    expect(createDay3.status).toBe(201);
    const day3 = ((await createDay3.json()) as { day: { id: string; dayIndex: number } }).day;
    expect(day3.dayIndex).toBe(2);

    // Update day 2
    const patchDay2 = await ctx.app.request(`/api/v1/trips/${trip.id}/days/${day2.id}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ title: "Alfama & Baixa", notes: "Take tram 28 early" }),
    });
    expect(patchDay2.status).toBe(200);
    const updatedDay2 = ((await patchDay2.json()) as { day: { title: string; notes: string } }).day;
    expect(updatedDay2.title).toBe("Alfama & Baixa");
    expect(updatedDay2.notes).toBe("Take tram 28 early");

    // Reject invalid day reorder (missing day, duplicate day)
    const badReorderMissing = await ctx.app.request(`/api/v1/trips/${trip.id}/days/reorder`, {
      method: "POST",
      headers,
      body: JSON.stringify({ dayIds: [day1.id, day2.id] }),
    });
    expect(badReorderMissing.status).toBe(400);

    const badReorderDuplicate = await ctx.app.request(`/api/v1/trips/${trip.id}/days/reorder`, {
      method: "POST",
      headers,
      body: JSON.stringify({ dayIds: [day1.id, day1.id, day3.id] }),
    });
    expect(badReorderDuplicate.status).toBe(400);

    // Valid atomic reorder: [day3, day1, day2]
    const reorderRes = await ctx.app.request(`/api/v1/trips/${trip.id}/days/reorder`, {
      method: "POST",
      headers,
      body: JSON.stringify({ dayIds: [day3.id, day1.id, day2.id] }),
    });
    expect(reorderRes.status).toBe(200);
    const reorderedBody = (await reorderRes.json()) as {
      days: Array<{ id: string; dayIndex: number }>;
    };
    expect(reorderedBody.days.map((d) => [d.id, d.dayIndex])).toEqual([
      [day3.id, 0],
      [day1.id, 1],
      [day2.id, 2],
    ]);

    // Seed an existing inbox stop and two stops inside day1 (currently at dayIndex 1)
    const inboxStopRes = await ctx.app.request(`/api/v1/trips/${trip.id}/stops`, {
      method: "POST",
      headers,
      body: JSON.stringify({ name: "Existing Inbox Spot", category: "food" }),
    });
    expect(inboxStopRes.status).toBe(201);
    const inboxStop = ((await inboxStopRes.json()) as { stop: { id: string; position: number } })
      .stop;
    expect(inboxStop.position).toBe(0);

    const d1StopARes = await ctx.app.request(`/api/v1/trips/${trip.id}/stops`, {
      method: "POST",
      headers,
      body: JSON.stringify({ dayId: day1.id, name: "Time Out Market", category: "food" }),
    });
    expect(d1StopARes.status).toBe(201);
    const d1StopA = ((await d1StopARes.json()) as { stop: { id: string } }).stop;

    const d1StopBRes = await ctx.app.request(`/api/v1/trips/${trip.id}/stops`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        dayId: day1.id,
        name: "Miradouro de Santa Catarina",
        category: "sight",
      }),
    });
    expect(d1StopBRes.status).toBe(201);
    const d1StopB = ((await d1StopBRes.json()) as { stop: { id: string } }).stop;

    // Delete day1 (middle day at dayIndex 1) -> stops move to inbox after existing inbox stop; remaining days re-indexed 0..1
    const deleteRes = await ctx.app.request(`/api/v1/trips/${trip.id}/days/${day1.id}`, {
      method: "DELETE",
      headers: ctx.authHeaders(owner.accessToken),
    });
    expect(deleteRes.status).toBe(200);
    expect(await deleteRes.json()).toEqual({ ok: true, movedStopCount: 2 });

    // Remaining days are [day3 (0), day2 (1)]
    const listAfterDelete = await ctx.app.request(`/api/v1/trips/${trip.id}/days`, {
      headers: ctx.authHeaders(owner.accessToken),
    });
    expect(listAfterDelete.status).toBe(200);
    const remaining = (await listAfterDelete.json()) as {
      days: Array<{ id: string; dayIndex: number }>;
    };
    expect(remaining.days.map((d) => [d.id, d.dayIndex])).toEqual([
      [day3.id, 0],
      [day2.id, 1],
    ]);

    // Deleting already-deleted day returns 404
    const deleteAgainRes = await ctx.app.request(`/api/v1/trips/${trip.id}/days/${day1.id}`, {
      method: "DELETE",
      headers: ctx.authHeaders(owner.accessToken),
    });
    expect(deleteAgainRes.status).toBe(404);

    // Inbox now contains existing inbox stop (pos 0) followed by day1 stops (pos 1, 2)
    const inboxAfterDeleteRes = await ctx.app.request(
      `/api/v1/trips/${trip.id}/stops?dayId=unscheduled`,
      { headers: ctx.authHeaders(owner.accessToken) },
    );
    expect(inboxAfterDeleteRes.status).toBe(200);
    const inboxAfterDelete = (await inboxAfterDeleteRes.json()) as {
      stops: Array<{ id: string; dayId: string | null; position: number }>;
    };
    expect(inboxAfterDelete.stops.map((s) => [s.id, s.dayId, s.position])).toEqual([
      [inboxStop.id, null, 0],
      [d1StopA.id, null, 1],
      [d1StopB.id, null, 2],
    ]);

    // Creating a stop on the soft-deleted day must fail with 400
    const createOnDeletedDay = await ctx.app.request(`/api/v1/trips/${trip.id}/stops`, {
      method: "POST",
      headers,
      body: JSON.stringify({ dayId: day1.id, name: "Should Fail" }),
    });
    expect(createOnDeletedDay.status).toBe(400);

    // Verify realtime events emitted
    const eventTypes = events.map((e) => e.type);
    expect(eventTypes).toContain("day.created");
    expect(eventTypes).toContain("day.updated");
    expect(eventTypes).toContain("day.reordered");
    expect(eventTypes).toContain("day.deleted");
    expect(eventTypes).toContain("stop.created");
  });

  it("supports stop creation, filtering, moving between inbox and days, visited toggling, and soft-delete", async () => {
    const owner = await ctx.registerUser();
    const trip = await ctx.createSampleTrip(owner.user.id);
    const headers = ctx.authHeaders(owner.accessToken, { "Content-Type": "application/json" });

    const dayRes = await ctx.app.request(`/api/v1/trips/${trip.id}/days`, {
      method: "POST",
      headers,
      body: JSON.stringify({ title: "Day 1" }),
    });
    const day = ((await dayRes.json()) as { day: { id: string } }).day;

    // Create inbox stop
    const s1Res = await ctx.app.request(`/api/v1/trips/${trip.id}/stops`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        name: "Pasteis de Belem",
        category: "cafe",
        address: "Rua de Belem 84",
        lat: 38.6975,
        lng: -9.2033,
        url: "https://pasteisdebelem.pt",
        estimatedCostCents: 1200,
        currency: "EUR",
        transportModeToNext: "walk",
      }),
    });
    expect(s1Res.status).toBe(201);
    const s1 = (
      (await s1Res.json()) as {
        stop: { id: string; dayId: string | null; position: number; visited: boolean };
      }
    ).stop;
    expect(s1.dayId).toBeNull();
    expect(s1.position).toBe(0);
    expect(s1.visited).toBe(false);

    // Create day stop
    const s2Res = await ctx.app.request(`/api/v1/trips/${trip.id}/stops`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        dayId: day.id,
        name: "Jeronimos Monastery",
        category: "sight",
        visited: true,
      }),
    });
    expect(s2Res.status).toBe(201);
    const s2 = (
      (await s2Res.json()) as {
        stop: { id: string; dayId: string | null; position: number; visited: boolean };
      }
    ).stop;
    expect(s2.dayId).toBe(day.id);
    expect(s2.position).toBe(0);
    expect(s2.visited).toBe(true);

    // Filter ?dayId=unscheduled
    const inboxRes = await ctx.app.request(`/api/v1/trips/${trip.id}/stops?dayId=unscheduled`, {
      headers: ctx.authHeaders(owner.accessToken),
    });
    expect(inboxRes.status).toBe(200);
    const inboxList = (await inboxRes.json()) as { stops: Array<{ id: string }> };
    expect(inboxList.stops.map((s) => s.id)).toEqual([s1.id]);

    // Filter ?dayId=<uuid>
    const dayStopsRes = await ctx.app.request(`/api/v1/trips/${trip.id}/stops?dayId=${day.id}`, {
      headers: ctx.authHeaders(owner.accessToken),
    });
    expect(dayStopsRes.status).toBe(200);
    const dayStopsList = (await dayStopsRes.json()) as { stops: Array<{ id: string }> };
    expect(dayStopsList.stops.map((s) => s.id)).toEqual([s2.id]);

    // Filter ?category=cafe
    const cafeRes = await ctx.app.request(`/api/v1/trips/${trip.id}/stops?category=cafe`, {
      headers: ctx.authHeaders(owner.accessToken),
    });
    expect(cafeRes.status).toBe(200);
    const cafeList = (await cafeRes.json()) as { stops: Array<{ id: string }> };
    expect(cafeList.stops.map((s) => s.id)).toEqual([s1.id]);

    // Filter ?visited=true and ?visited=false
    const visitedTrueRes = await ctx.app.request(`/api/v1/trips/${trip.id}/stops?visited=true`, {
      headers: ctx.authHeaders(owner.accessToken),
    });
    expect(visitedTrueRes.status).toBe(200);
    expect(
      ((await visitedTrueRes.json()) as { stops: Array<{ id: string }> }).stops.map((s) => s.id),
    ).toEqual([s2.id]);

    const visitedFalseRes = await ctx.app.request(`/api/v1/trips/${trip.id}/stops?visited=false`, {
      headers: ctx.authHeaders(owner.accessToken),
    });
    expect(visitedFalseRes.status).toBe(200);
    expect(
      ((await visitedFalseRes.json()) as { stops: Array<{ id: string }> }).stops.map((s) => s.id),
    ).toEqual([s1.id]);

    // PATCH s1: move from inbox to day (places at end: position 1) and toggle visited
    const moveRes = await ctx.app.request(`/api/v1/trips/${trip.id}/stops/${s1.id}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ dayId: day.id, visited: true, notes: "Get custard tarts warm" }),
    });
    expect(moveRes.status).toBe(200);
    const moved = (
      (await moveRes.json()) as {
        stop: {
          id: string;
          dayId: string | null;
          position: number;
          visited: boolean;
          notes: string | null;
        };
      }
    ).stop;
    expect(moved.dayId).toBe(day.id);
    expect(moved.position).toBe(1);
    expect(moved.visited).toBe(true);
    expect(moved.notes).toBe("Get custard tarts warm");

    // GET single stop
    const getRes = await ctx.app.request(`/api/v1/trips/${trip.id}/stops/${s1.id}`, {
      headers: ctx.authHeaders(owner.accessToken),
    });
    expect(getRes.status).toBe(200);
    expect(((await getRes.json()) as { stop: { id: string } }).stop.id).toBe(s1.id);

    // DELETE soft-deletes stop and hides it from GET and list
    const delRes = await ctx.app.request(`/api/v1/trips/${trip.id}/stops/${s1.id}`, {
      method: "DELETE",
      headers: ctx.authHeaders(owner.accessToken),
    });
    expect(delRes.status).toBe(200);
    expect(await delRes.json()).toEqual({ ok: true });

    const getDeletedRes = await ctx.app.request(`/api/v1/trips/${trip.id}/stops/${s1.id}`, {
      headers: ctx.authHeaders(owner.accessToken),
    });
    expect(getDeletedRes.status).toBe(404);

    const listAfterDel = await ctx.app.request(`/api/v1/trips/${trip.id}/stops`, {
      headers: ctx.authHeaders(owner.accessToken),
    });
    expect(
      ((await listAfterDel.json()) as { stops: Array<{ id: string }> }).stops.map((s) => s.id),
    ).toEqual([s2.id]);
  });

  it("supports atomic POST /stops/reorder across days and inbox", async () => {
    const owner = await ctx.registerUser();
    const trip = await ctx.createSampleTrip(owner.user.id);
    const headers = ctx.authHeaders(owner.accessToken, { "Content-Type": "application/json" });

    const dayARes = await ctx.app.request(`/api/v1/trips/${trip.id}/days`, {
      method: "POST",
      headers,
      body: JSON.stringify({ title: "Day A" }),
    });
    const dayA = ((await dayARes.json()) as { day: { id: string } }).day;

    const dayBRes = await ctx.app.request(`/api/v1/trips/${trip.id}/days`, {
      method: "POST",
      headers,
      body: JSON.stringify({ title: "Day B" }),
    });
    const dayB = ((await dayBRes.json()) as { day: { id: string } }).day;

    const stop1 = (
      (await (
        await ctx.app.request(`/api/v1/trips/${trip.id}/stops`, {
          method: "POST",
          headers,
          body: JSON.stringify({ dayId: dayA.id, name: "Stop 1" }),
        })
      ).json()) as { stop: { id: string } }
    ).stop;

    const stop2 = (
      (await (
        await ctx.app.request(`/api/v1/trips/${trip.id}/stops`, {
          method: "POST",
          headers,
          body: JSON.stringify({ dayId: dayA.id, name: "Stop 2" }),
        })
      ).json()) as { stop: { id: string } }
    ).stop;

    const stop3 = (
      (await (
        await ctx.app.request(`/api/v1/trips/${trip.id}/stops`, {
          method: "POST",
          headers,
          body: JSON.stringify({ dayId: null, name: "Inbox Stop 3" }),
        })
      ).json()) as { stop: { id: string } }
    ).stop;

    // Duplicate stopIds rejected
    const dupRes = await ctx.app.request(`/api/v1/trips/${trip.id}/stops/reorder`, {
      method: "POST",
      headers,
      body: JSON.stringify({ dayId: dayB.id, stopIds: [stop1.id, stop1.id] }),
    });
    expect(dupRes.status).toBe(400);

    // Move stop3 and stop1 into Day B in order [stop3, stop1]
    const reorderDayBRes = await ctx.app.request(`/api/v1/trips/${trip.id}/stops/reorder`, {
      method: "POST",
      headers,
      body: JSON.stringify({ dayId: dayB.id, stopIds: [stop3.id, stop1.id] }),
    });
    expect(reorderDayBRes.status).toBe(200);
    const dayBStops = (
      (await reorderDayBRes.json()) as {
        stops: Array<{ id: string; dayId: string | null; position: number }>;
      }
    ).stops;
    expect(dayBStops.map((s) => [s.id, s.dayId, s.position])).toEqual([
      [stop3.id, dayB.id, 0],
      [stop1.id, dayB.id, 1],
    ]);

    // Move stop2 to Unscheduled Inbox (dayId: null)
    const reorderInboxRes = await ctx.app.request(`/api/v1/trips/${trip.id}/stops/reorder`, {
      method: "POST",
      headers,
      body: JSON.stringify({ dayId: null, stopIds: [stop2.id] }),
    });
    expect(reorderInboxRes.status).toBe(200);
    const inboxStops = (
      (await reorderInboxRes.json()) as {
        stops: Array<{ id: string; dayId: string | null; position: number }>;
      }
    ).stops;
    expect(inboxStops.map((s) => [s.id, s.dayId, s.position])).toEqual([[stop2.id, null, 0]]);
  });

  it("enforces RBAC and prevents cross-trip IDOR", async () => {
    const ownerA = await ctx.registerUser();
    const editorA = await ctx.registerUser();
    const viewerA = await ctx.registerUser();
    const outsider = await ctx.registerUser();

    const tripA = await ctx.createSampleTrip(ownerA.user.id, { title: "Trip A" });
    const tripB = await ctx.createSampleTrip(outsider.user.id, { title: "Trip B" });

    const now = new Date().toISOString();
    await ctx.db.insert(tripMembers).values([
      {
        id: randomUUID(),
        tripId: tripA.id,
        userId: editorA.user.id,
        role: "editor",
        joinedAt: now,
      },
      {
        id: randomUUID(),
        tripId: tripA.id,
        userId: viewerA.user.id,
        role: "viewer",
        joinedAt: now,
      },
    ]);

    // Create day & stop in Trip A and Trip B
    const dayARes = await ctx.app.request(`/api/v1/trips/${tripA.id}/days`, {
      method: "POST",
      headers: ctx.authHeaders(editorA.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ title: "A Day 1" }),
    });
    expect(dayARes.status).toBe(201);
    const dayA = ((await dayARes.json()) as { day: { id: string } }).day;

    const stopARes = await ctx.app.request(`/api/v1/trips/${tripA.id}/stops`, {
      method: "POST",
      headers: ctx.authHeaders(editorA.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ dayId: dayA.id, name: "A Stop 1" }),
    });
    expect(stopARes.status).toBe(201);
    const stopA = ((await stopARes.json()) as { stop: { id: string } }).stop;

    const dayBRes = await ctx.app.request(`/api/v1/trips/${tripB.id}/days`, {
      method: "POST",
      headers: ctx.authHeaders(outsider.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ title: "B Day 1" }),
    });
    expect(dayBRes.status).toBe(201);
    const dayB = ((await dayBRes.json()) as { day: { id: string } }).day;

    const stopBRes = await ctx.app.request(`/api/v1/trips/${tripB.id}/stops`, {
      method: "POST",
      headers: ctx.authHeaders(outsider.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ dayId: dayB.id, name: "B Stop 1" }),
    });
    expect(stopBRes.status).toBe(201);
    const stopB = ((await stopBRes.json()) as { stop: { id: string } }).stop;

    // Viewer can read Trip A days and stops
    expect(
      (
        await ctx.app.request(`/api/v1/trips/${tripA.id}/days`, {
          headers: ctx.authHeaders(viewerA.accessToken),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await ctx.app.request(`/api/v1/trips/${tripA.id}/stops`, {
          headers: ctx.authHeaders(viewerA.accessToken),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await ctx.app.request(`/api/v1/trips/${tripA.id}/stops/${stopA.id}`, {
          headers: ctx.authHeaders(viewerA.accessToken),
        })
      ).status,
    ).toBe(200);

    // Viewer cannot mutate days or stops (403)
    const viewerHeaders = ctx.authHeaders(viewerA.accessToken, {
      "Content-Type": "application/json",
    });
    expect(
      (
        await ctx.app.request(`/api/v1/trips/${tripA.id}/days`, {
          method: "POST",
          headers: viewerHeaders,
          body: JSON.stringify({ title: "Blocked" }),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await ctx.app.request(`/api/v1/trips/${tripA.id}/days/${dayA.id}`, {
          method: "PATCH",
          headers: viewerHeaders,
          body: JSON.stringify({ title: "Blocked" }),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await ctx.app.request(`/api/v1/trips/${tripA.id}/days/${dayA.id}`, {
          method: "DELETE",
          headers: ctx.authHeaders(viewerA.accessToken),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await ctx.app.request(`/api/v1/trips/${tripA.id}/days/reorder`, {
          method: "POST",
          headers: viewerHeaders,
          body: JSON.stringify({ dayIds: [dayA.id] }),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await ctx.app.request(`/api/v1/trips/${tripA.id}/stops`, {
          method: "POST",
          headers: viewerHeaders,
          body: JSON.stringify({ name: "Blocked" }),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await ctx.app.request(`/api/v1/trips/${tripA.id}/stops/${stopA.id}`, {
          method: "PATCH",
          headers: viewerHeaders,
          body: JSON.stringify({ visited: true }),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await ctx.app.request(`/api/v1/trips/${tripA.id}/stops/${stopA.id}`, {
          method: "DELETE",
          headers: ctx.authHeaders(viewerA.accessToken),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await ctx.app.request(`/api/v1/trips/${tripA.id}/stops/reorder`, {
          method: "POST",
          headers: viewerHeaders,
          body: JSON.stringify({ dayId: dayA.id, stopIds: [stopA.id] }),
        })
      ).status,
    ).toBe(403);

    // Non-member gets 403 on Trip A
    expect(
      (
        await ctx.app.request(`/api/v1/trips/${tripA.id}/days`, {
          headers: ctx.authHeaders(outsider.accessToken),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await ctx.app.request(`/api/v1/trips/${tripA.id}/stops`, {
          headers: ctx.authHeaders(outsider.accessToken),
        })
      ).status,
    ).toBe(403);

    // Cross-trip IDOR attempts: referencing Trip B's dayB/stopB inside Trip A's routes
    const editorHeaders = ctx.authHeaders(editorA.accessToken, {
      "Content-Type": "application/json",
    });
    expect(
      (
        await ctx.app.request(`/api/v1/trips/${tripA.id}/days/${dayB.id}`, {
          method: "PATCH",
          headers: editorHeaders,
          body: JSON.stringify({ title: "Hijacked" }),
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await ctx.app.request(`/api/v1/trips/${tripA.id}/days/${dayB.id}`, {
          method: "DELETE",
          headers: ctx.authHeaders(editorA.accessToken),
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await ctx.app.request(`/api/v1/trips/${tripA.id}/days/reorder`, {
          method: "POST",
          headers: editorHeaders,
          body: JSON.stringify({ dayIds: [dayB.id] }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await ctx.app.request(`/api/v1/trips/${tripA.id}/stops`, {
          method: "POST",
          headers: editorHeaders,
          body: JSON.stringify({ dayId: dayB.id, name: "Cross-trip" }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await ctx.app.request(`/api/v1/trips/${tripA.id}/stops/${stopB.id}`, {
          headers: ctx.authHeaders(editorA.accessToken),
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await ctx.app.request(`/api/v1/trips/${tripA.id}/stops/${stopA.id}`, {
          method: "PATCH",
          headers: editorHeaders,
          body: JSON.stringify({ dayId: dayB.id }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await ctx.app.request(`/api/v1/trips/${tripA.id}/stops/${stopB.id}`, {
          method: "PATCH",
          headers: editorHeaders,
          body: JSON.stringify({ name: "Hijacked" }),
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await ctx.app.request(`/api/v1/trips/${tripA.id}/stops/${stopB.id}`, {
          method: "DELETE",
          headers: ctx.authHeaders(editorA.accessToken),
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await ctx.app.request(`/api/v1/trips/${tripA.id}/stops/reorder`, {
          method: "POST",
          headers: editorHeaders,
          body: JSON.stringify({ dayId: dayB.id, stopIds: [stopA.id] }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await ctx.app.request(`/api/v1/trips/${tripA.id}/stops/reorder`, {
          method: "POST",
          headers: editorHeaders,
          body: JSON.stringify({ dayId: dayA.id, stopIds: [stopB.id] }),
        })
      ).status,
    ).toBe(400);
  });

  it("exposes OpenAPI 3.1.0 documentation for Days and Stops routes", async () => {
    const res = await ctx.app.request("/openapi.json");
    expect(res.status).toBe(200);
    const doc = (await res.json()) as {
      openapi: string;
      paths: Record<string, unknown>;
    };
    expect(doc.openapi).toBe("3.1.0");
    expect(doc.paths["/api/v1/trips/{tripId}/days"]).toBeDefined();
    expect(doc.paths["/api/v1/trips/{tripId}/days/reorder"]).toBeDefined();
    expect(doc.paths["/api/v1/trips/{tripId}/days/{dayId}"]).toBeDefined();
    expect(doc.paths["/api/v1/trips/{tripId}/stops"]).toBeDefined();
    expect(doc.paths["/api/v1/trips/{tripId}/stops/reorder"]).toBeDefined();
    expect(doc.paths["/api/v1/trips/{tripId}/stops/{stopId}"]).toBeDefined();
  });
});
