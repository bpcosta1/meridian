import { createRoute } from "@hono/zod-openapi";
import { authSecurity, createRouter, defaultErrorResponses } from "../../lib/openapi";
import { requireAuth, requireTripRole } from "../../middleware/auth";
import {
  GeoReverseQuerySchema,
  GeoReverseResponseSchema,
  GeoSearchQuerySchema,
  GeoSearchResponseSchema,
  OptimizeDayBodySchema,
  OptimizeDayParamSchema,
  OptimizeDayResponseSchema,
  RouteBodySchema,
  RouteResponseSchema,
  WeatherQuerySchema,
  WeatherResponseSchema,
} from "./schemas";
import { optimizeDay, reversePlace, routePath, searchPlaces, weatherForecast } from "./service";

const searchPlacesRoute = createRoute({
  method: "get",
  path: "/api/v1/geo/search",
  tags: ["Geo"],
  summary: "Search places using Photon geocoder",
  security: authSecurity,
  middleware: [requireAuth],
  request: {
    query: GeoSearchQuerySchema,
  },
  responses: {
    200: {
      description: "Matching places mapped to Meridian stop categories",
      content: { "application/json": { schema: GeoSearchResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
  },
});

const reverseGeocodeRoute = createRoute({
  method: "get",
  path: "/api/v1/geo/reverse",
  tags: ["Geo"],
  summary: "Reverse-geocode coordinates using Photon",
  security: authSecurity,
  middleware: [requireAuth],
  request: {
    query: GeoReverseQuerySchema,
  },
  responses: {
    200: {
      description: "Nearest geocoded place, or null when unmatched",
      content: { "application/json": { schema: GeoReverseResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
  },
});

const routeWaypointsRoute = createRoute({
  method: "post",
  path: "/api/v1/geo/route",
  tags: ["Geo"],
  summary: "Calculate route geometry and leg estimates via OSRM with straight-line fallback",
  security: authSecurity,
  middleware: [requireAuth],
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: RouteBodySchema } },
    },
  },
  responses: {
    200: {
      description: "Computed route geometry, distance, duration, and leg breakdown",
      content: { "application/json": { schema: RouteResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
  },
});

const weatherForecastRoute = createRoute({
  method: "get",
  path: "/api/v1/geo/weather",
  tags: ["Geo"],
  summary: "Get daily weather forecast via Open-Meteo",
  security: authSecurity,
  middleware: [requireAuth],
  request: {
    query: WeatherQuerySchema,
  },
  responses: {
    200: {
      description: "Daily weather summary for requested date window",
      content: { "application/json": { schema: WeatherResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
  },
});

const optimizeDayRoute = createRoute({
  method: "post",
  path: "/api/v1/trips/{tripId}/days/{dayId}/optimize",
  tags: ["Geo"],
  summary: "Optimize stop order for a trip day using nearest-neighbor and 2-opt",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("editor")],
  request: {
    params: OptimizeDayParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: OptimizeDayBodySchema } },
    },
  },
  responses: {
    200: {
      description: "Optimized stop order and distance savings",
      content: { "application/json": { schema: OptimizeDayResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

export function createGeoRouter() {
  const router = createRouter();

  router.openapi(searchPlacesRoute, async (c) => {
    const deps = c.get("deps");
    const query = c.req.valid("query");
    const result = await searchPlaces(deps, {
      q: query.q,
      lat: query.lat,
      lng: query.lng,
      limit: query.limit,
    });
    return c.json(result, 200);
  });

  router.openapi(reverseGeocodeRoute, async (c) => {
    const deps = c.get("deps");
    const query = c.req.valid("query");
    const result = await reversePlace(deps, {
      lat: query.lat,
      lng: query.lng,
    });
    return c.json(result, 200);
  });

  router.openapi(routeWaypointsRoute, async (c) => {
    const deps = c.get("deps");
    const body = c.req.valid("json");
    const result = await routePath(deps, {
      mode: body.mode,
      waypoints: body.waypoints,
    });
    return c.json(result, 200);
  });

  router.openapi(weatherForecastRoute, async (c) => {
    const deps = c.get("deps");
    const query = c.req.valid("query");
    const result = await weatherForecast(deps, {
      lat: query.lat,
      lng: query.lng,
      startDate: query.startDate,
      endDate: query.endDate,
    });
    return c.json(result, 200);
  });

  router.openapi(optimizeDayRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId, dayId } = c.req.valid("param");
    const body = c.req.valid("json");
    const result = await optimizeDay(deps, {
      tripId,
      dayId,
      apply: body.apply,
      fixStart: body.fixStart,
      fixEnd: body.fixEnd,
      userId: user.id,
    });
    return c.json(result, 200);
  });

  return router;
}
