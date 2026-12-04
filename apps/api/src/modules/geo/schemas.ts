import { z } from "@hono/zod-openapi";
import { STOP_CATEGORIES } from "../../db/schema";

const IsoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format");

export const CoordinateSchema = z
  .object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  })
  .openapi("Coordinate");

export const GeoSearchQuerySchema = z.object({
  q: z.string().trim().min(1).max(200),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  limit: z.coerce.number().int().min(1).max(20).default(10),
});

export const GeoReverseQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

export const GeoPlaceSchema = z
  .object({
    name: z.string(),
    category: z.enum(STOP_CATEGORIES),
    osmType: z.string().nullable(),
    osmValue: z.string().nullable(),
    address: z.string().nullable(),
    lat: z.number().min(-90).max(90).nullable(),
    lng: z.number().min(-180).max(180).nullable(),
    externalPlaceId: z.string().nullable(),
    country: z.string().nullable(),
    city: z.string().nullable(),
  })
  .openapi("GeoPlace");

export const GeoSearchResponseSchema = z
  .object({
    places: z.array(GeoPlaceSchema),
  })
  .openapi("GeoSearchResponse");

export const GeoReverseResponseSchema = z
  .object({
    place: GeoPlaceSchema.nullable(),
  })
  .openapi("GeoReverseResponse");

export const RouteModeSchema = z.enum(["walk", "drive", "bike"]).openapi("RouteMode");

export const RouteBodySchema = z
  .object({
    mode: RouteModeSchema,
    waypoints: z.array(CoordinateSchema).min(2).max(50),
  })
  .openapi("RouteBody");

export const RouteLineStringSchema = z
  .object({
    type: z.literal("LineString"),
    coordinates: z.array(z.tuple([z.number(), z.number()])),
  })
  .openapi("RouteLineString");

export const RouteLegSchema = z
  .object({
    distanceMeters: z.number().nonnegative(),
    durationSeconds: z.number().nonnegative(),
  })
  .openapi("RouteLeg");

export const RouteResponseSchema = z
  .object({
    mode: RouteModeSchema,
    distanceMeters: z.number().nonnegative(),
    durationSeconds: z.number().nonnegative(),
    geometry: RouteLineStringSchema,
    legs: z.array(RouteLegSchema),
    isFallback: z.boolean(),
  })
  .openapi("RouteResponse");

export const WeatherQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  startDate: IsoDateSchema,
  endDate: IsoDateSchema,
});

export const WeatherDaySchema = z
  .object({
    date: z.string(),
    tempMaxC: z.number().nullable(),
    tempMinC: z.number().nullable(),
    precipitationMm: z.number().nullable(),
    weatherCode: z.number().int().nullable(),
  })
  .openapi("WeatherDay");

export const WeatherResponseSchema = z
  .object({
    lat: z.number(),
    lng: z.number(),
    startDate: z.string(),
    endDate: z.string(),
    days: z.array(WeatherDaySchema),
  })
  .openapi("WeatherResponse");

export const OptimizeDayParamSchema = z.object({
  tripId: z.string().uuid(),
  dayId: z.string().uuid(),
});

export const OptimizeDayBodySchema = z
  .object({
    apply: z.boolean().default(false),
    fixStart: z.boolean().default(false),
    fixEnd: z.boolean().default(false),
  })
  .openapi("OptimizeDayBody");

export const OptimizeDayResponseSchema = z
  .object({
    dayId: z.string().uuid(),
    originalDistanceMeters: z.number().nonnegative(),
    optimizedDistanceMeters: z.number().nonnegative(),
    savedMeters: z.number().nonnegative(),
    orderedStopIds: z.array(z.string().uuid()),
    applied: z.boolean(),
  })
  .openapi("OptimizeDayResponse");

export type GeoPlace = z.infer<typeof GeoPlaceSchema>;
export type RouteMode = z.infer<typeof RouteModeSchema>;
export type RouteResponse = z.infer<typeof RouteResponseSchema>;
export type WeatherDay = z.infer<typeof WeatherDaySchema>;
export type WeatherResponse = z.infer<typeof WeatherResponseSchema>;
export type OptimizeDayResponse = z.infer<typeof OptimizeDayResponseSchema>;
