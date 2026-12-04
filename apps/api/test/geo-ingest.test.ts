import { beforeEach, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { bookings, stops, tripDays } from "../src/db/schema";
import { decryptSecret } from "../src/lib/crypto";
import { clearGeoCache } from "../src/modules/geo";
import { optimizeStops, routeDistance } from "../src/modules/geo/optimizer";
import { createTestContext } from "./helpers";

describe("geo, routing, weather, optimization, and smart ingest", () => {
  beforeEach(() => {
    clearGeoCache();
  });

  test("Photon search and reverse geocoding map OSM categories and cache responses", async () => {
    let fetchCount = 0;
    const ctx = createTestContext({
      fetchFn: async (input) => {
        fetchCount += 1;
        const url = String(input);
        if (url.includes("/api?")) {
          return new Response(
            JSON.stringify({
              features: [
                {
                  properties: {
                    name: "Fabrica Coffee Roasters",
                    osm_type: "N",
                    osm_id: 12345,
                    osm_key: "amenity",
                    osm_value: "cafe",
                    street: "Rua das Flores",
                    city: "Lisbon",
                    country: "Portugal",
                  },
                  geometry: { coordinates: [-9.1442, 38.7117] },
                },
                {
                  properties: {
                    name: "Belem Tower",
                    osm_type: "W",
                    osm_id: 98765,
                    osm_key: "historic",
                    osm_value: "monument",
                    city: "Lisbon",
                    country: "Portugal",
                  },
                  geometry: { coordinates: [-9.2159, 38.6916] },
                },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.includes("/reverse?")) {
          return new Response(
            JSON.stringify({
              features: [
                {
                  properties: {
                    name: "Praca do Comercio",
                    osm_type: "W",
                    osm_id: 555,
                    osm_key: "tourism",
                    osm_value: "attraction",
                    city: "Lisbon",
                    country: "Portugal",
                  },
                  geometry: { coordinates: [-9.1367, 38.7075] },
                },
              ],
            }),
            { status: 200 },
          );
        }
        return new Response("Not found", { status: 404 });
      },
    });

    try {
      const { accessToken } = await ctx.registerUser();
      const headers = ctx.authHeaders(accessToken);

      const firstSearch = await ctx.app.request(
        "/api/v1/geo/search?q=coffee&lat=38.71&lng=-9.14&limit=5",
        { headers },
      );
      expect(firstSearch.status).toBe(200);
      const searchBody = (await firstSearch.json()) as {
        places: Array<{ name: string; category: string; externalPlaceId: string | null }>;
      };
      expect(searchBody.places).toHaveLength(2);
      expect(searchBody.places[0]?.category).toBe("cafe");
      expect(searchBody.places[0]?.externalPlaceId).toBe("N/12345");
      expect(searchBody.places[1]?.category).toBe("sight");

      // Second identical query should hit the 10-minute cache.
      const secondSearch = await ctx.app.request(
        "/api/v1/geo/search?q=coffee&lat=38.71&lng=-9.14&limit=5",
        { headers },
      );
      expect(secondSearch.status).toBe(200);
      expect(fetchCount).toBe(1);

      const firstReverse = await ctx.app.request("/api/v1/geo/reverse?lat=38.7075&lng=-9.1367", {
        headers,
      });
      expect(firstReverse.status).toBe(200);
      const reverseBody = (await firstReverse.json()) as {
        place: { name: string; category: string } | null;
      };
      expect(reverseBody.place?.name).toBe("Praca do Comercio");
      expect(reverseBody.place?.category).toBe("sight");

      const secondReverse = await ctx.app.request("/api/v1/geo/reverse?lat=38.7075&lng=-9.1367", {
        headers,
      });
      expect(secondReverse.status).toBe(200);
      expect(fetchCount).toBe(2);
    } finally {
      ctx.close();
    }
  });

  test("OSRM routing returns geometry and falls back to Haversine when OSRM fails", async () => {
    let failUpstream = false;
    const ctx = createTestContext({
      fetchFn: async () => {
        if (failUpstream) {
          return new Response("Service unavailable", { status: 503 });
        }
        return new Response(
          JSON.stringify({
            routes: [
              {
                distance: 1450,
                duration: 1080,
                geometry: {
                  type: "LineString",
                  coordinates: [
                    [-9.1393, 38.7223],
                    [-9.142, 38.715],
                    [-9.1367, 38.7075],
                  ],
                },
                legs: [
                  { distance: 800, duration: 600 },
                  { distance: 650, duration: 480 },
                ],
              },
            ],
          }),
          { status: 200 },
        );
      },
    });

    try {
      const { accessToken } = await ctx.registerUser();
      const headers = ctx.authHeaders(accessToken, { "Content-Type": "application/json" });

      const osrmRes = await ctx.app.request("/api/v1/geo/route", {
        method: "POST",
        headers,
        body: JSON.stringify({
          mode: "walk",
          waypoints: [
            { lat: 38.7223, lng: -9.1393 },
            { lat: 38.7075, lng: -9.1367 },
          ],
        }),
      });
      expect(osrmRes.status).toBe(200);
      const osrmBody = (await osrmRes.json()) as {
        isFallback: boolean;
        distanceMeters: number;
        legs: Array<{ distanceMeters: number }>;
        geometry: { type: string; coordinates: number[][] };
      };
      expect(osrmBody.isFallback).toBe(false);
      expect(osrmBody.distanceMeters).toBe(1450);
      expect(osrmBody.legs).toHaveLength(2);
      expect(osrmBody.geometry.type).toBe("LineString");

      failUpstream = true;
      const fallbackRes = await ctx.app.request("/api/v1/geo/route", {
        method: "POST",
        headers,
        body: JSON.stringify({
          mode: "walk",
          waypoints: [
            { lat: 0, lng: 0 },
            { lat: 0, lng: 0.01 },
          ],
        }),
      });
      expect(fallbackRes.status).toBe(200);
      const fallbackBody = (await fallbackRes.json()) as {
        isFallback: boolean;
        distanceMeters: number;
        durationSeconds: number;
        legs: Array<{ distanceMeters: number; durationSeconds: number }>;
        geometry: { type: string; coordinates: number[][] };
      };
      expect(fallbackBody.isFallback).toBe(true);
      expect(fallbackBody.distanceMeters).toBeGreaterThan(1000);
      expect(fallbackBody.legs).toHaveLength(1);
      expect(fallbackBody.geometry.coordinates).toEqual([
        [0, 0],
        [0.01, 0],
      ]);
    } finally {
      ctx.close();
    }
  });

  test("Open-Meteo weather forecast caches daily responses and validates date range", async () => {
    let weatherCalls = 0;
    const ctx = createTestContext({
      fetchFn: async () => {
        weatherCalls += 1;
        return new Response(
          JSON.stringify({
            daily: {
              time: ["2026-10-10", "2026-10-11"],
              temperature_2m_max: [23.4, 21.8],
              temperature_2m_min: [15.1, 14.3],
              precipitation_sum: [0, 1.2],
              weather_code: [1, 61],
            },
          }),
          { status: 200 },
        );
      },
    });

    try {
      const { accessToken } = await ctx.registerUser();
      const headers = ctx.authHeaders(accessToken);
      const path =
        "/api/v1/geo/weather?lat=38.72&lng=-9.14&startDate=2026-10-10&endDate=2026-10-11";

      const res1 = await ctx.app.request(path, { headers });
      expect(res1.status).toBe(200);
      const body1 = (await res1.json()) as { days: Array<{ date: string; weatherCode: number }> };
      expect(body1.days).toHaveLength(2);
      expect(body1.days[1]?.weatherCode).toBe(61);

      const res2 = await ctx.app.request(path, { headers });
      expect(res2.status).toBe(200);
      expect(weatherCalls).toBe(1);

      const badRange = await ctx.app.request(
        "/api/v1/geo/weather?lat=38.72&lng=-9.14&startDate=2026-10-12&endDate=2026-10-10",
        { headers },
      );
      expect(badRange.status).toBe(400);
    } finally {
      ctx.close();
    }
  });

  test("optimizer honors fixStart/fixEnd, preserves missing-coord stops, checks day existence, and persists apply=true", async () => {
    const unitStops = [
      { id: "s1", lat: 0, lng: 0 },
      { id: "s2", lat: 0, lng: 3 },
      { id: "s3", lat: 0, lng: 1 },
      { id: "s4", lat: 0, lng: 2 },
      { id: "no-coords-1", lat: null, lng: null },
      { id: "no-coords-2", lat: null, lng: null },
    ];
    const unitOrdered = optimizeStops(unitStops, { fixStart: true, fixEnd: false });
    expect(unitOrdered[0]?.id).toBe("s1");
    expect(unitOrdered.slice(-2).map((s) => s.id)).toEqual(["no-coords-1", "no-coords-2"]);
    expect(routeDistance(unitOrdered)).toBeLessThan(routeDistance(unitStops));

    const ctx = createTestContext();
    try {
      const { user, accessToken } = await ctx.registerUser();
      const trip = await ctx.createSampleTrip(user.id);
      const headers = ctx.authHeaders(accessToken, { "Content-Type": "application/json" });
      const now = new Date().toISOString();

      const dayId = randomUUID();
      const deletedDayId = randomUUID();
      await ctx.db.insert(tripDays).values([
        {
          id: dayId,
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

      // Unknown dayId -> 404
      const missingRes = await ctx.app.request(
        `/api/v1/trips/${trip.id}/days/${randomUUID()}/optimize`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({ apply: false }),
        },
      );
      expect(missingRes.status).toBe(404);

      // Soft-deleted dayId -> 404
      const deletedRes = await ctx.app.request(
        `/api/v1/trips/${trip.id}/days/${deletedDayId}/optimize`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({ apply: false }),
        },
      );
      expect(deletedRes.status).toBe(404);

      const stopA = randomUUID();
      const stopB = randomUUID();
      const stopC = randomUUID();
      const stopD = randomUUID();
      const stopNoCoord = randomUUID();

      await ctx.db.insert(stops).values([
        {
          id: stopA,
          tripId: trip.id,
          dayId,
          position: 0,
          name: "Start",
          lat: 0,
          lng: 0,
          createdById: user.id,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: stopB,
          tripId: trip.id,
          dayId,
          position: 1,
          name: "Detour Far",
          lat: 0,
          lng: 2,
          createdById: user.id,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: stopC,
          tripId: trip.id,
          dayId,
          position: 2,
          name: "Middle",
          lat: 0,
          lng: 1,
          createdById: user.id,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: stopD,
          tripId: trip.id,
          dayId,
          position: 3,
          name: "End",
          lat: 0,
          lng: 3,
          createdById: user.id,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: stopNoCoord,
          tripId: trip.id,
          dayId,
          position: 4,
          name: "Unmapped note",
          lat: null,
          lng: null,
          createdById: user.id,
          createdAt: now,
          updatedAt: now,
        },
      ]);

      const broadcasted: string[] = [];
      ctx.realtime.join(
        trip.id,
        "c1",
        { id: user.id, name: user.name },
        {
          send: (data: string) => broadcasted.push(data),
        },
      );

      const optRes = await ctx.app.request(`/api/v1/trips/${trip.id}/days/${dayId}/optimize`, {
        method: "POST",
        headers,
        body: JSON.stringify({ apply: true, fixStart: true, fixEnd: true }),
      });
      expect(optRes.status).toBe(200);
      const optBody = (await optRes.json()) as {
        orderedStopIds: string[];
        applied: boolean;
        savedMeters: number;
      };
      expect(optBody.applied).toBe(true);
      expect(optBody.savedMeters).toBeGreaterThan(0);
      expect(optBody.orderedStopIds).toEqual([stopA, stopC, stopB, stopD, stopNoCoord]);

      const persisted = await ctx.db
        .select()
        .from(stops)
        .where(eq(stops.dayId, dayId))
        .orderBy(asc(stops.position));
      expect(persisted.map((s) => s.id)).toEqual([stopA, stopC, stopB, stopD, stopNoCoord]);

      const reorderEvent = broadcasted.find((msg) => msg.includes("stop.reordered"));
      expect(reorderEvent).toBeDefined();
    } finally {
      ctx.close();
    }
  });

  test("heuristic ingest deduplicates Google Maps links/hotel dates, appends positions, and encrypts confirmation codes", async () => {
    const ctx = createTestContext();

    try {
      const { user, accessToken } = await ctx.registerUser();
      const trip = await ctx.createSampleTrip(user.id);
      const headers = ctx.authHeaders(accessToken, { "Content-Type": "application/json" });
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

      // Pre-existing stop at position 0 so autoCommit must start at position 1.
      await ctx.db.insert(stops).values({
        id: randomUUID(),
        tripId: trip.id,
        dayId,
        position: 0,
        name: "Existing Stop",
        createdById: user.id,
        createdAt: now,
        updatedAt: now,
      });

      const wsMessages: string[] = [];
      ctx.realtime.join(
        trip.id,
        "ws-1",
        { id: user.id, name: user.name },
        {
          send: (msg: string) => wsMessages.push(msg),
        },
      );

      const sampleText = [
        "https://www.google.com/maps/place/Time+Out+Market/@38.7071,-9.1459,17z",
        "Flight TP 1042",
        "PNR: ABC987",
        "Hotel AlmaLusa",
        "Check-in: 2026-10-10",
        "Check-out: 2026-10-13",
        "EUR 120.50",
        "- Alfama Miradouro",
        "1. Belem Tower",
      ].join("\n");

      const res = await ctx.app.request(`/api/v1/trips/${trip.id}/ingest`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          text: sampleText,
          dayId,
          autoCommit: true,
        }),
      });
      expect(res.status).toBe(200);

      const body = (await res.json()) as {
        source: string;
        committed: boolean;
        stops: Array<{ name: string; lat: number | null; lng: number | null }>;
        bookings: Array<{
          type: string;
          title: string;
          confirmationCode: string | null;
          startsAt: string | null;
          endsAt: string | null;
          priceCents: number | null;
          currency: string | null;
        }>;
        createdStopIds: string[];
        createdBookingIds: string[];
      };

      expect(body.source).toBe("heuristic");
      expect(body.committed).toBe(true);

      // Google Maps /place/Name/@lat,lng must produce 1 combined stop + 2 bulleted stops = 3 stops.
      expect(body.stops).toHaveLength(3);
      expect(body.stops[0]?.name).toBe("Time Out Market");
      expect(body.stops[0]?.lat).toBeCloseTo(38.7071, 4);
      expect(body.stops[0]?.lng).toBeCloseTo(-9.1459, 4);

      // Flight + merged Hotel (NOT two separate hotel bookings).
      expect(body.bookings).toHaveLength(2);
      expect(body.bookings[0]?.type).toBe("flight");
      expect(body.bookings[0]?.confirmationCode).toBe("ABC987");
      expect(body.bookings[1]?.type).toBe("hotel");
      expect(body.bookings[1]?.title).toBe("Hotel AlmaLusa");
      expect(body.bookings[1]?.startsAt).toBe("2026-10-10");
      expect(body.bookings[1]?.endsAt).toBe("2026-10-13");
      expect(body.bookings[1]?.priceCents).toBe(12050);
      expect(body.bookings[1]?.currency).toBe("EUR");

      // Positions in DB must append after Existing Stop (0 -> 1, 2, 3).
      const savedStops = await ctx.db
        .select()
        .from(stops)
        .where(eq(stops.dayId, dayId))
        .orderBy(asc(stops.position));
      expect(savedStops.map((s) => s.position)).toEqual([0, 1, 2, 3]);

      // Confirmation code encrypted at rest and not leaked in WS broadcasts.
      const savedBookings = await ctx.db
        .select()
        .from(bookings)
        .where(eq(bookings.tripId, trip.id));
      const flightRow = savedBookings.find((b) => b.type === "flight");
      expect(flightRow?.confirmationCodeEncrypted).toBeTruthy();
      expect(flightRow?.confirmationCodeEncrypted).not.toContain("ABC987");
      expect(decryptSecret(flightRow!.confirmationCodeEncrypted!, ctx.config.ENCRYPTION_KEY)).toBe(
        "ABC987",
      );
      expect(wsMessages.some((m) => m.includes("ABC987"))).toBe(false);
      expect(wsMessages.some((m) => m.includes("stop.created"))).toBe(true);
      expect(wsMessages.some((m) => m.includes("booking.created"))).toBe(true);

      // Unknown dayId on ingest returns 404.
      const badDayRes = await ctx.app.request(`/api/v1/trips/${trip.id}/ingest`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          text: "- Valid Stop",
          dayId: randomUUID(),
        }),
      });
      expect(badDayRes.status).toBe(404);
    } finally {
      ctx.close();
    }
  });

  test("LLM ingest extracts structured JSON when configured and falls back to heuristic on errors", async () => {
    let returnInvalidJson = false;
    const ctx = createTestContext({
      env: {
        LLM_API_URL: "https://llm.example.test/v1",
        LLM_API_KEY: "test-key",
      },
      fetchFn: async () => {
        if (returnInvalidJson) {
          return new Response(
            JSON.stringify({
              choices: [{ message: { content: "not-valid-json" } }],
            }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    stops: [{ name: "LX Factory", category: "shopping" }],
                    bookings: [
                      {
                        type: "restaurant",
                        title: "Taberna da Rua das Flores",
                        confirmationCode: "RES42",
                      },
                    ],
                  }),
                },
              },
            ],
          }),
          { status: 200 },
        );
      },
    });

    try {
      const { user, accessToken } = await ctx.registerUser();
      const trip = await ctx.createSampleTrip(user.id);
      const headers = ctx.authHeaders(accessToken, { "Content-Type": "application/json" });

      const llmRes = await ctx.app.request(`/api/v1/trips/${trip.id}/ingest`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          text: "Check out LX Factory and dinner at Taberna",
          autoCommit: false,
        }),
      });
      expect(llmRes.status).toBe(200);
      const llmBody = (await llmRes.json()) as {
        source: string;
        committed: boolean;
        stops: Array<{ name: string; category: string }>;
        bookings: Array<{ title: string; confirmationCode: string | null }>;
      };
      expect(llmBody.source).toBe("llm");
      expect(llmBody.committed).toBe(false);
      expect(llmBody.stops[0]?.name).toBe("LX Factory");
      expect(llmBody.stops[0]?.category).toBe("shopping");
      expect(llmBody.bookings[0]?.confirmationCode).toBe("RES42");

      // Invalid LLM JSON falls back cleanly to heuristic parser.
      returnInvalidJson = true;
      const fallbackRes = await ctx.app.request(`/api/v1/trips/${trip.id}/ingest`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          text: "- Castelo de Sao Jorge",
          autoCommit: false,
        }),
      });
      expect(fallbackRes.status).toBe(200);
      const fallbackBody = (await fallbackRes.json()) as {
        source: string;
        stops: Array<{ name: string }>;
      };
      expect(fallbackBody.source).toBe("heuristic");
      expect(fallbackBody.stops[0]?.name).toBe("Castelo de Sao Jorge");

      // OpenAPI document exposes typed geo and ingest routes.
      const openapiRes = await ctx.app.request("/openapi.json");
      expect(openapiRes.status).toBe(200);
      const spec = (await openapiRes.json()) as { paths: Record<string, unknown> };
      expect(spec.paths["/api/v1/geo/search"]).toBeDefined();
      expect(spec.paths["/api/v1/geo/reverse"]).toBeDefined();
      expect(spec.paths["/api/v1/geo/route"]).toBeDefined();
      expect(spec.paths["/api/v1/geo/weather"]).toBeDefined();
      expect(spec.paths["/api/v1/trips/{tripId}/days/{dayId}/optimize"]).toBeDefined();
      expect(spec.paths["/api/v1/trips/{tripId}/ingest"]).toBeDefined();
    } finally {
      ctx.close();
    }
  });
});
