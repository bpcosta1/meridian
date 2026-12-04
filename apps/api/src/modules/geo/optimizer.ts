export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface GeoStop {
  id: string;
  lat: number | null;
  lng: number | null;
}

export interface OptimizeStopsOptions {
  fixStart?: boolean;
  fixEnd?: boolean;
}

const EARTH_RADIUS_METERS = 6_371_000;
const IMPROVEMENT_EPSILON_METERS = 1e-3;
const MAX_TWO_OPT_PASSES = 1_000;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function hasCoordinates(stop: GeoStop): stop is { id: string; lat: number; lng: number } {
  return (
    typeof stop.lat === "number" &&
    Number.isFinite(stop.lat) &&
    typeof stop.lng === "number" &&
    Number.isFinite(stop.lng)
  );
}

/**
 * Computes great-circle distance in meters between two WGS84 coordinates.
 */
export function haversineMeters(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * sinLng * sinLng;
  return EARTH_RADIUS_METERS * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}

function stopDistance(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  return haversineMeters({ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng });
}

/**
 * Total straight-line travel distance across stops with valid coordinates, in order.
 */
export function routeDistance(stops: readonly GeoStop[]): number {
  const mappable = stops.filter(hasCoordinates);
  let total = 0;
  for (let i = 1; i < mappable.length; i++) {
    total += stopDistance(mappable[i - 1]!, mappable[i]!);
  }
  return total;
}

/**
 * Orders geocoded stops using Nearest Neighbor construction followed by 2-opt local search.
 * Stops missing coordinates are preserved at the end in their original order.
 */
export function optimizeStops(
  stops: readonly GeoStop[],
  options: OptimizeStopsOptions = {},
): GeoStop[] {
  const valid = stops.filter(hasCoordinates);
  const missing = stops.filter((stop) => !hasCoordinates(stop));

  if (valid.length < 3) {
    return [...valid, ...missing];
  }

  const remaining = [...valid];
  const fixedStart = options.fixStart ? remaining.shift() : undefined;
  const fixedEnd = options.fixEnd ? remaining.pop() : undefined;

  const ordered: Array<{ id: string; lat: number; lng: number }> = [];
  if (fixedStart) {
    ordered.push(fixedStart);
  } else if (remaining.length > 0) {
    ordered.push(remaining.shift()!);
  }

  while (remaining.length > 0) {
    const current = ordered[ordered.length - 1]!;
    let bestIndex = 0;
    let bestDistance = stopDistance(current, remaining[0]!);
    for (let i = 1; i < remaining.length; i++) {
      const candidateDistance = stopDistance(current, remaining[i]!);
      if (candidateDistance < bestDistance) {
        bestDistance = candidateDistance;
        bestIndex = i;
      }
    }
    ordered.push(remaining.splice(bestIndex, 1)[0]!);
  }

  // Append fixedEnd before 2-opt so edges connecting into fixedEnd are scored during swaps.
  if (fixedEnd) {
    ordered.push(fixedEnd);
  }

  const firstMutable = fixedStart ? 1 : 0;
  const lastExclusive = ordered.length - (fixedEnd ? 1 : 0);

  let improved = true;
  let pass = 0;
  while (improved && pass < MAX_TWO_OPT_PASSES) {
    improved = false;
    pass += 1;

    for (let i = firstMutable; i < lastExclusive - 1; i++) {
      for (let j = i + 1; j < lastExclusive; j++) {
        const beforeEdge = i > 0 ? stopDistance(ordered[i - 1]!, ordered[i]!) : 0;
        const afterEdge = j + 1 < ordered.length ? stopDistance(ordered[j]!, ordered[j + 1]!) : 0;
        const currentCost = beforeEdge + afterEdge;

        const newBeforeEdge = i > 0 ? stopDistance(ordered[i - 1]!, ordered[j]!) : 0;
        const newAfterEdge =
          j + 1 < ordered.length ? stopDistance(ordered[i]!, ordered[j + 1]!) : 0;
        const candidateCost = newBeforeEdge + newAfterEdge;

        if (candidateCost + IMPROVEMENT_EPSILON_METERS < currentCost) {
          const reversedSegment = ordered.slice(i, j + 1).reverse();
          ordered.splice(i, j - i + 1, ...reversedSegment);
          improved = true;
        }
      }
    }
  }

  return [...ordered, ...missing];
}
