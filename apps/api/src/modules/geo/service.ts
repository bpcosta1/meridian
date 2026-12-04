import { and, asc, eq, isNull } from "drizzle-orm";
import { type STOP_CATEGORIES, stops, tripDays } from "../../db/schema";
import { AppError, badRequest, notFound } from "../../lib/errors";
import type { AppDeps } from "../../lib/openapi";
import { TtlCache } from "./cache";
import { haversineMeters, optimizeStops, routeDistance } from "./optimizer";
import type {
  GeoPlace,
  OptimizeDayResponse,
  RouteMode,
  RouteResponse,
  WeatherDay,
  WeatherResponse,
} from "./schemas";

type StopCategory = (typeof STOP_CATEGORIES)[number];

const PLACE_CACHE_TTL_MS = 10 * 60 * 1000;
const WEATHER_CACHE_TTL_MS = 30 * 60 * 1000;
const UPSTREAM_TIMEOUT_MS = 8000;

const OSRM_PROFILES: Record<RouteMode, string> = {
  walk: "foot",
  drive: "car",
  bike: "bike",
};

const FALLBACK_SPEEDS_MPS: Record<RouteMode, number> = {
  walk: 1.35,
  bike: 4.5,
  drive: 13.9,
};

const OSM_VALUE_TO_CATEGORY: Record<string, StopCategory> = {
  // Cafe
  cafe: "cafe",
  coffee_shop: "cafe",
  bakery: "cafe",
  ice_cream: "cafe",
  tea: "cafe",
  pastry: "cafe",
  // Food
  restaurant: "food",
  fast_food: "food",
  food_court: "food",
  biergarten: "food",
  bistro: "food",
  deli: "food",
  // Nightlife
  bar: "nightlife",
  pub: "nightlife",
  nightclub: "nightlife",
  casino: "nightlife",
  cinema: "nightlife",
  theatre: "nightlife",
  music_venue: "nightlife",
  // Stay
  hotel: "stay",
  hostel: "stay",
  motel: "stay",
  guest_house: "stay",
  apartment: "stay",
  resort: "stay",
  camp_site: "stay",
  chalet: "stay",
  lodging: "stay",
  // Transit
  station: "transit",
  railway_station: "transit",
  subway_entrance: "transit",
  tram_stop: "transit",
  bus_station: "transit",
  bus_stop: "transit",
  ferry_terminal: "transit",
  aerodrome: "transit",
  airport: "transit",
  heliport: "transit",
  parking: "transit",
  taxi: "transit",
  halt: "transit",
  // Sight
  attraction: "sight",
  museum: "sight",
  monument: "sight",
  memorial: "sight",
  castle: "sight",
  ruins: "sight",
  viewpoint: "sight",
  gallery: "sight",
  artwork: "sight",
  church: "sight",
  cathedral: "sight",
  temple: "sight",
  mosque: "sight",
  palace: "sight",
  tower: "sight",
  fountain: "sight",
  historic: "sight",
  heritage: "sight",
  landmark: "sight",
  // Shopping
  shop: "shopping",
  mall: "shopping",
  supermarket: "shopping",
  department_store: "shopping",
  marketplace: "shopping",
  boutique: "shopping",
  books: "shopping",
  gift: "shopping",
  convenience: "shopping",
  // Activity
  park: "activity",
  garden: "activity",
  beach: "activity",
  nature_reserve: "activity",
  theme_park: "activity",
  zoo: "activity",
  aquarium: "activity",
  sports_centre: "activity",
  swimming_pool: "activity",
  stadium: "activity",
  spa: "activity",
  trail: "activity",
  hiking: "activity",
  water_park: "activity",
  playground: "activity",
};

const geoCache = new TtlCache<unknown>(500);

export function clearGeoCache(): void {
  geoCache.clear();
}

export function mapOsmToStopCategory(
  osmValue?: string | null,
  osmKey?: string | null,
  fallbackType?: string | null,
): StopCategory {
  const candidates = [osmValue, fallbackType]
    .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
    .map((value) => value.trim().toLowerCase());

  for (const candidate of candidates) {
    const mapped = OSM_VALUE_TO_CATEGORY[candidate];
    if (mapped) {
      return mapped;
    }
  }

  const normalizedKey = osmKey?.trim().toLowerCase();
  if (normalizedKey === "shop") return "shopping";
  if (normalizedKey === "tourism" || normalizedKey === "historic") return "sight";
  if (normalizedKey === "leisure") return "activity";
  if (
    normalizedKey === "railway" ||
    normalizedKey === "aeroway" ||
    normalizedKey === "public_transport"
  ) {
    return "transit";
  }

  return "other";
}

interface PhotonFeatureProperties {
  name?: string;
  street?: string;
  housenumber?: string;
  district?: string;
  city?: string;
  county?: string;
  country?: string;
  osm_id?: string | number;
  osm_type?: string;
  osm_key?: string;
  osm_value?: string;
  type?: string;
}

interface PhotonFeature {
  properties?: PhotonFeatureProperties;
  geometry?: {
    coordinates?: [number, number];
  };
}

interface PhotonResponse {
  features?: PhotonFeature[];
}

function mapPhotonFeature(
  feature: PhotonFeature,
  fallbackCoords?: { lat: number; lng: number },
): GeoPlace {
  const props = feature.properties ?? {};
  const coords = feature.geometry?.coordinates;
  const lng =
    typeof coords?.[0] === "number" && Number.isFinite(coords[0])
      ? coords[0]
      : (fallbackCoords?.lng ?? null);
  const lat =
    typeof coords?.[1] === "number" && Number.isFinite(coords[1])
      ? coords[1]
      : (fallbackCoords?.lat ?? null);

  const addressParts = [
    props.housenumber,
    props.street,
    props.district,
    props.city,
    props.country,
  ].filter((part): part is string => typeof part === "string" && part.trim().length > 0);
  const address = addressParts.length > 0 ? addressParts.join(", ") : null;

  const osmType = typeof props.osm_type === "string" ? props.osm_type : null;
  const osmValue =
    typeof props.osm_value === "string"
      ? props.osm_value
      : typeof props.type === "string"
        ? props.type
        : null;
  const externalPlaceId =
    props.osm_id !== undefined && props.osm_id !== null
      ? `${osmType ?? "osm"}/${String(props.osm_id)}`
      : null;

  return {
    name: props.name ?? props.street ?? address ?? "Unknown place",
    category: mapOsmToStopCategory(props.osm_value, props.osm_key, props.type),
    osmType,
    osmValue,
    address,
    lat,
    lng,
    externalPlaceId,
    country: props.country ?? null,
    city: props.city ?? props.county ?? null,
  };
}

export async function searchPlaces(
  deps: AppDeps,
  params: {
    q: string;
    lat?: number;
    lng?: number;
    limit: number;
  },
): Promise<{ places: GeoPlace[] }> {
  const normalizedQuery = params.q.trim().toLowerCase();
  const cacheKey = `search:${normalizedQuery}:${params.lat?.toFixed(4) ?? ""}:${params.lng?.toFixed(4) ?? ""}:${params.limit}`;
  const cached = geoCache.get(cacheKey) as { places: GeoPlace[] } | undefined;
  if (cached) {
    return cached;
  }

  const url = new URL(`${deps.config.PHOTON_BASE_URL}/api`);
  url.searchParams.set("q", params.q.trim());
  url.searchParams.set("limit", String(params.limit));
  if (params.lat !== undefined && params.lng !== undefined) {
    url.searchParams.set("lat", String(params.lat));
    url.searchParams.set("lon", String(params.lng));
  }

  let response: Response;
  try {
    response = await deps.fetchFn(url.toString(), {
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch {
    throw new AppError(502, "GEO_UPSTREAM_ERROR", "Place search service unavailable");
  }

  if (!response.ok) {
    throw new AppError(502, "GEO_UPSTREAM_ERROR", "Place search service unavailable");
  }

  const payload = (await response.json()) as PhotonResponse;
  const places = (payload.features ?? []).map((feature) => mapPhotonFeature(feature));
  const result = { places };
  geoCache.set(cacheKey, result, PLACE_CACHE_TTL_MS);
  return result;
}

export async function reversePlace(
  deps: AppDeps,
  params: {
    lat: number;
    lng: number;
  },
): Promise<{ place: GeoPlace | null }> {
  const cacheKey = `reverse:${params.lat.toFixed(5)}:${params.lng.toFixed(5)}`;
  const cached = geoCache.get(cacheKey) as { place: GeoPlace | null } | undefined;
  if (cached) {
    return cached;
  }

  const url = new URL(`${deps.config.PHOTON_BASE_URL}/reverse`);
  url.searchParams.set("lat", String(params.lat));
  url.searchParams.set("lon", String(params.lng));

  let response: Response;
  try {
    response = await deps.fetchFn(url.toString(), {
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch {
    throw new AppError(502, "GEO_UPSTREAM_ERROR", "Reverse geocoding service unavailable");
  }

  if (!response.ok) {
    throw new AppError(502, "GEO_UPSTREAM_ERROR", "Reverse geocoding service unavailable");
  }

  const payload = (await response.json()) as PhotonResponse;
  const firstFeature = payload.features?.[0];
  const result = {
    place: firstFeature
      ? mapPhotonFeature(firstFeature, { lat: params.lat, lng: params.lng })
      : null,
  };
  geoCache.set(cacheKey, result, PLACE_CACHE_TTL_MS);
  return result;
}

interface OsrmRouteResponse {
  routes?: Array<{
    distance?: number;
    duration?: number;
    geometry?: {
      type?: string;
      coordinates?: Array<[number, number]>;
    };
    legs?: Array<{
      distance?: number;
      duration?: number;
    }>;
  }>;
}

function buildStraightLineFallback(
  mode: RouteMode,
  waypoints: ReadonlyArray<{ lat: number; lng: number }>,
): RouteResponse {
  const speed = FALLBACK_SPEEDS_MPS[mode];
  const legs = waypoints.slice(1).map((waypoint, index) => {
    const distanceMeters = haversineMeters(waypoints[index]!, waypoint);
    return {
      distanceMeters,
      durationSeconds: distanceMeters / speed,
    };
  });

  const distanceMeters = legs.reduce((sum, leg) => sum + leg.distanceMeters, 0);
  const durationSeconds = legs.reduce((sum, leg) => sum + leg.durationSeconds, 0);

  return {
    mode,
    distanceMeters,
    durationSeconds,
    geometry: {
      type: "LineString",
      coordinates: waypoints.map((wp) => [wp.lng, wp.lat] as [number, number]),
    },
    legs,
    isFallback: true,
  };
}

export async function routePath(
  deps: AppDeps,
  params: {
    mode: RouteMode;
    waypoints: Array<{ lat: number; lng: number }>;
  },
): Promise<RouteResponse> {
  const { mode, waypoints } = params;
  const profile = OSRM_PROFILES[mode];
  const coordList = waypoints.map((wp) => `${wp.lng},${wp.lat}`).join(";");
  const url = `${deps.config.OSRM_BASE_URL}/route/v1/${profile}/${coordList}?overview=full&geometries=geojson&steps=false`;

  try {
    const response = await deps.fetchFn(url, {
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    if (!response.ok) {
      return buildStraightLineFallback(mode, waypoints);
    }

    const data = (await response.json()) as OsrmRouteResponse;
    const primaryRoute = data.routes?.[0];
    if (
      !primaryRoute ||
      typeof primaryRoute.distance !== "number" ||
      typeof primaryRoute.duration !== "number" ||
      primaryRoute.geometry?.type !== "LineString" ||
      !Array.isArray(primaryRoute.geometry.coordinates)
    ) {
      return buildStraightLineFallback(mode, waypoints);
    }

    const legs = (primaryRoute.legs ?? []).map((leg) => ({
      distanceMeters: typeof leg.distance === "number" ? leg.distance : 0,
      durationSeconds: typeof leg.duration === "number" ? leg.duration : 0,
    }));

    return {
      mode,
      distanceMeters: primaryRoute.distance,
      durationSeconds: primaryRoute.duration,
      geometry: {
        type: "LineString",
        coordinates: primaryRoute.geometry.coordinates,
      },
      legs,
      isFallback: false,
    };
  } catch {
    return buildStraightLineFallback(mode, waypoints);
  }
}

interface OpenMeteoResponse {
  daily?: {
    time?: string[];
    temperature_2m_max?: Array<number | null>;
    temperature_2m_min?: Array<number | null>;
    precipitation_sum?: Array<number | null>;
    weather_code?: Array<number | null>;
  };
}

export async function weatherForecast(
  deps: AppDeps,
  params: {
    lat: number;
    lng: number;
    startDate: string;
    endDate: string;
  },
): Promise<WeatherResponse> {
  if (params.startDate > params.endDate) {
    throw badRequest("startDate must be on or before endDate", undefined, "INVALID_DATE_RANGE");
  }

  const cacheKey = `weather:${params.lat.toFixed(3)}:${params.lng.toFixed(3)}:${params.startDate}:${params.endDate}`;
  const cached = geoCache.get(cacheKey) as WeatherResponse | undefined;
  if (cached) {
    return cached;
  }

  const url = new URL(`${deps.config.OPEN_METEO_BASE_URL}/v1/forecast`);
  url.searchParams.set("latitude", String(params.lat));
  url.searchParams.set("longitude", String(params.lng));
  url.searchParams.set(
    "daily",
    "temperature_2m_max,temperature_2m_min,precipitation_sum,weather_code",
  );
  url.searchParams.set("start_date", params.startDate);
  url.searchParams.set("end_date", params.endDate);
  url.searchParams.set("timezone", "auto");

  let response: Response;
  try {
    response = await deps.fetchFn(url.toString(), {
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch {
    throw new AppError(502, "GEO_UPSTREAM_ERROR", "Weather service unavailable");
  }

  if (!response.ok) {
    throw new AppError(502, "GEO_UPSTREAM_ERROR", "Weather service unavailable");
  }

  const payload = (await response.json()) as OpenMeteoResponse;
  const daily = payload.daily;
  const dates = daily?.time ?? [];
  const days: WeatherDay[] = dates.map((date, idx) => ({
    date,
    tempMaxC: daily?.temperature_2m_max?.[idx] ?? null,
    tempMinC: daily?.temperature_2m_min?.[idx] ?? null,
    precipitationMm: daily?.precipitation_sum?.[idx] ?? null,
    weatherCode: daily?.weather_code?.[idx] ?? null,
  }));

  const result: WeatherResponse = {
    lat: params.lat,
    lng: params.lng,
    startDate: params.startDate,
    endDate: params.endDate,
    days,
  };
  geoCache.set(cacheKey, result, WEATHER_CACHE_TTL_MS);
  return result;
}

export async function optimizeDay(
  deps: AppDeps,
  params: {
    tripId: string;
    dayId: string;
    apply: boolean;
    fixStart: boolean;
    fixEnd: boolean;
    userId: string;
  },
): Promise<OptimizeDayResponse> {
  const { tripId, dayId, apply, fixStart, fixEnd, userId } = params;

  const dayRows = await deps.db
    .select({ id: tripDays.id })
    .from(tripDays)
    .where(and(eq(tripDays.id, dayId), eq(tripDays.tripId, tripId), isNull(tripDays.deletedAt)))
    .limit(1);

  if (!dayRows[0]) {
    throw notFound("Day not found");
  }

  const stopRows = await deps.db
    .select({
      id: stops.id,
      lat: stops.lat,
      lng: stops.lng,
    })
    .from(stops)
    .where(and(eq(stops.tripId, tripId), eq(stops.dayId, dayId), isNull(stops.deletedAt)))
    .orderBy(asc(stops.position), asc(stops.createdAt));

  const ordered = optimizeStops(stopRows, { fixStart, fixEnd });
  const originalDistanceMeters = routeDistance(stopRows);
  const optimizedDistanceMeters = routeDistance(ordered);
  const savedMeters = Math.max(0, originalDistanceMeters - optimizedDistanceMeters);
  const orderedStopIds = ordered.map((stop) => stop.id);

  if (apply && orderedStopIds.length > 0) {
    const now = new Date().toISOString();
    await deps.db.transaction(async (tx) => {
      for (let position = 0; position < orderedStopIds.length; position++) {
        const stopId = orderedStopIds[position]!;
        await tx
          .update(stops)
          .set({ position, updatedAt: now })
          .where(and(eq(stops.id, stopId), eq(stops.tripId, tripId), isNull(stops.deletedAt)));
      }
    });

    deps.realtime.broadcast(tripId, {
      type: "stop.reordered",
      actorId: userId,
      payload: {
        dayId,
        stopIds: orderedStopIds,
      },
    });
  }

  return {
    dayId,
    originalDistanceMeters,
    optimizedDistanceMeters,
    savedMeters,
    orderedStopIds,
    applied: apply,
  };
}
