import type { STOP_CATEGORIES } from "../../db/schema";
import { type DraftBooking, type DraftStop, ExtractPayloadSchema } from "./schemas";

type StopCategory = (typeof STOP_CATEGORIES)[number];

const AIRLINE_NAMES: Record<string, string> = {
  TP: "TAP Air Portugal",
  UA: "United Airlines",
  LH: "Lufthansa",
  BA: "British Airways",
  AF: "Air France",
  AA: "American Airlines",
  DL: "Delta Air Lines",
  U2: "easyJet",
  FR: "Ryanair",
  KL: "KLM",
  IB: "Iberia",
  LX: "SWISS",
};

const KNOWN_AIRLINE_CODES = new Set(Object.keys(AIRLINE_NAMES));

const URL_REGEX = /https?:\/\/[^\s<>()]+/g;
const PLACE_PATH_REGEX = /\/place\/([^/@?]+)/i;
const AT_COORDS_REGEX = /@(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)/;
const FLIGHT_WITH_PREFIX_REGEX = /\bFlight\s+([A-Za-z0-9]{2})\s*(\d{2,4})\b/i;
const FLIGHT_CODE_REGEX = /\b([A-Z]{2}|[A-Z]\d|\d[A-Z])\s*(\d{2,4})\b/;
const CONFIRMATION_REGEX =
  /(?:Confirmation(?:\s*(?:Code|Number|#))?|Booking\s*(?:Ref(?:erence)?|Code)|PNR|Reservation(?:\s*(?:Code|#))?)\s*[:#]?\s*([A-Z0-9]{5,12})\b/i;
const HOTEL_LINE_REGEX =
  /^(?:[-*•]\s*|\d+[.)]\s*)?((?:Hotel|Hostel|Resort|Villa|Inn|Apartments?)\s+.+|(?:Hotel|Stay|Accommodation)\s*:\s*.+)$/i;
const CHECK_IN_REGEX = /Check-?in\s*[:#]?\s*(\d{4}-\d{2}-\d{2})/i;
const CHECK_OUT_REGEX = /Check-?out\s*[:#]?\s*(\d{4}-\d{2}-\d{2})/i;
const PRICE_PREFIX_REGEX = /(\$|€|£|\bUSD\b|\bEUR\b|\bGBP\b)\s*(\d+(?:[.,]\d{1,2})?)/i;
const PRICE_SUFFIX_REGEX = /(\d+(?:[.,]\d{1,2})?)\s*(USD|EUR|GBP)\b/i;
const BULLET_LINE_REGEX = /^(?:[-*•]\s*|\d+[.)]\s*)(.+)$/;

function trimUrlTrailingPunctuation(rawUrl: string): string {
  return rawUrl.replace(/[.,;!?)]+$/, "");
}

function isValidCoordinatePair(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function inferStopCategory(name: string): StopCategory {
  const lower = name.toLowerCase();
  if (/\b(cafe|coffee|bakery|espresso|pastelaria|pastry)\b/.test(lower)) return "cafe";
  if (/\b(restaurant|bistro|market|mercado|tasca|taberna|ramen|pizza|sushi)\b/.test(lower))
    return "food";
  if (/\b(bar|pub|club|lounge|rooftop)\b/.test(lower)) return "nightlife";
  if (/\b(hotel|hostel|resort|villa|inn)\b/.test(lower)) return "stay";
  if (/\b(station|airport|terminal|ferry|metro|tram)\b/.test(lower)) return "transit";
  if (
    /\b(tower|museum|castle|palace|cathedral|church|monument|miradouro|viewpoint|gallery)\b/.test(
      lower,
    )
  ) {
    return "sight";
  }
  if (/\b(park|garden|beach|trail|hike|tour|aquarium|zoo)\b/.test(lower)) return "activity";
  if (/\b(shop|mall|store|bookstore|livraria)\b/.test(lower)) return "shopping";
  return "other";
}

function makeDraftStop(partial: Partial<DraftStop> & { name: string }): DraftStop {
  return {
    name: partial.name,
    category: partial.category ?? inferStopCategory(partial.name),
    address: partial.address ?? null,
    lat: partial.lat ?? null,
    lng: partial.lng ?? null,
    url: partial.url ?? null,
    notes: partial.notes ?? null,
  };
}

function makeDraftBooking(partial: Partial<DraftBooking> & { title: string }): DraftBooking {
  return {
    type: partial.type ?? "other",
    title: partial.title,
    provider: partial.provider ?? null,
    confirmationCode: partial.confirmationCode ?? null,
    startsAt: partial.startsAt ?? null,
    endsAt: partial.endsAt ?? null,
    priceCents: partial.priceCents ?? null,
    currency: partial.currency ?? null,
    locationName: partial.locationName ?? null,
    notes: partial.notes ?? null,
  };
}

function parsePrice(line: string): { priceCents: number; currency: string } | null {
  const prefixMatch = PRICE_PREFIX_REGEX.exec(line);
  if (prefixMatch?.[1] && prefixMatch[2]) {
    const symbol = prefixMatch[1].toUpperCase();
    const numeric = Number(prefixMatch[2].replace(",", "."));
    if (Number.isFinite(numeric) && numeric >= 0) {
      const currency =
        symbol === "$" || symbol === "USD"
          ? "USD"
          : symbol === "£" || symbol === "GBP"
            ? "GBP"
            : "EUR";
      return { priceCents: Math.round(numeric * 100), currency };
    }
  }

  const suffixMatch = PRICE_SUFFIX_REGEX.exec(line);
  if (suffixMatch?.[1] && suffixMatch[2]) {
    const numeric = Number(suffixMatch[1].replace(",", "."));
    if (Number.isFinite(numeric) && numeric >= 0) {
      return {
        priceCents: Math.round(numeric * 100),
        currency: suffixMatch[2].toUpperCase(),
      };
    }
  }

  return null;
}

function extractGoogleMapsStops(text: string): {
  mapStops: DraftStop[];
  consumedUrls: Set<string>;
} {
  const mapStops: DraftStop[] = [];
  const consumedUrls = new Set<string>();
  const capturedCoordKeys = new Set<string>();

  for (const match of text.matchAll(URL_REGEX)) {
    const url = trimUrlTrailingPunctuation(match[0]);
    const placeMatch = PLACE_PATH_REGEX.exec(url);
    const coordMatch = AT_COORDS_REGEX.exec(url);

    if (!placeMatch && !coordMatch) {
      continue;
    }

    let lat: number | null = null;
    let lng: number | null = null;
    if (coordMatch?.[1] && coordMatch[2]) {
      const parsedLat = Number(coordMatch[1]);
      const parsedLng = Number(coordMatch[2]);
      if (isValidCoordinatePair(parsedLat, parsedLng)) {
        lat = parsedLat;
        lng = parsedLng;
        capturedCoordKeys.add(`${coordMatch[1]},${coordMatch[2]}`);
      }
    }

    let name = "Google Maps location";
    if (placeMatch?.[1]) {
      try {
        name = decodeURIComponent(placeMatch[1].replaceAll("+", " ")).trim() || name;
      } catch {
        name = placeMatch[1].replaceAll("+", " ").trim() || name;
      }
    }

    consumedUrls.add(url);
    mapStops.push(makeDraftStop({ name, lat, lng, url }));
  }

  // Handle bare @lat,lng coordinates that were not part of an already-parsed URL.
  const bareCoordMatch = AT_COORDS_REGEX.exec(text);
  if (bareCoordMatch?.[1] && bareCoordMatch[2]) {
    const key = `${bareCoordMatch[1]},${bareCoordMatch[2]}`;
    if (!capturedCoordKeys.has(key)) {
      const lat = Number(bareCoordMatch[1]);
      const lng = Number(bareCoordMatch[2]);
      if (isValidCoordinatePair(lat, lng)) {
        mapStops.push(makeDraftStop({ name: "Google Maps location", lat, lng }));
      }
    }
  }

  return { mapStops, consumedUrls };
}

function matchFlight(
  line: string,
): { code: string; number: string; provider: string | null } | null {
  const prefixed = FLIGHT_WITH_PREFIX_REGEX.exec(line);
  if (prefixed?.[1] && prefixed[2]) {
    const code = prefixed[1].toUpperCase();
    return {
      code,
      number: prefixed[2],
      provider: AIRLINE_NAMES[code] ?? null,
    };
  }

  const direct = FLIGHT_CODE_REGEX.exec(line);
  if (direct?.[1] && direct[2]) {
    const code = direct[1].toUpperCase();
    if (KNOWN_AIRLINE_CODES.has(code)) {
      return {
        code,
        number: direct[2],
        provider: AIRLINE_NAMES[code] ?? null,
      };
    }
  }

  return null;
}

/**
 * Deterministic zero-key parser for travel confirmations, Google Maps links, and bullet lists.
 */
export function extractHeuristically(text: string): {
  source: "heuristic";
  stops: DraftStop[];
  bookings: DraftBooking[];
} {
  const rawStops: DraftStop[] = [];
  const bookings: DraftBooking[] = [];

  const { mapStops, consumedUrls } = extractGoogleMapsStops(text);
  rawStops.push(...mapStops);

  let activeHotelBooking: DraftBooking | null = null;
  let lastBooking: DraftBooking | null = null;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      continue;
    }

    let lineConsumedAsBooking = false;

    const flight = matchFlight(line);
    if (flight) {
      const flightBooking = makeDraftBooking({
        type: "flight",
        title: `Flight ${flight.code} ${flight.number}`,
        provider: flight.provider,
      });
      bookings.push(flightBooking);
      lastBooking = flightBooking;
      lineConsumedAsBooking = true;
    }

    const hotelMatch = HOTEL_LINE_REGEX.exec(line);
    if (hotelMatch?.[1]) {
      const cleanedTitle = hotelMatch[1]
        .replace(/^(?:Hotel|Stay|Accommodation)\s*:\s*/i, "")
        .trim();
      if (cleanedTitle) {
        if (activeHotelBooking && activeHotelBooking.title === "Hotel stay") {
          activeHotelBooking.title = cleanedTitle;
          lastBooking = activeHotelBooking;
        } else {
          const hotelBooking = makeDraftBooking({
            type: "hotel",
            title: cleanedTitle,
          });
          bookings.push(hotelBooking);
          activeHotelBooking = hotelBooking;
          lastBooking = hotelBooking;
        }
        lineConsumedAsBooking = true;
      }
    }

    const checkInMatch = CHECK_IN_REGEX.exec(line);
    const checkOutMatch = CHECK_OUT_REGEX.exec(line);
    if (checkInMatch?.[1] || checkOutMatch?.[1]) {
      if (!activeHotelBooking) {
        activeHotelBooking = makeDraftBooking({
          type: "hotel",
          title: "Hotel stay",
        });
        bookings.push(activeHotelBooking);
      }
      if (checkInMatch?.[1]) {
        activeHotelBooking.startsAt = checkInMatch[1];
      }
      if (checkOutMatch?.[1]) {
        activeHotelBooking.endsAt = checkOutMatch[1];
      }
      lastBooking = activeHotelBooking;
      lineConsumedAsBooking = true;
    }

    const confMatch = CONFIRMATION_REGEX.exec(line);
    if (confMatch?.[1]) {
      const target = lastBooking ?? bookings[0];
      if (target && !target.confirmationCode) {
        target.confirmationCode = confMatch[1].toUpperCase();
      } else {
        const genericBooking = makeDraftBooking({
          type: "other",
          title: "Reservation",
          confirmationCode: confMatch[1].toUpperCase(),
        });
        bookings.push(genericBooking);
        lastBooking = genericBooking;
      }
      lineConsumedAsBooking = true;
    }

    const price = parsePrice(line);
    if (price) {
      const target = lastBooking ?? bookings[0];
      if (target && target.priceCents === null) {
        target.priceCents = price.priceCents;
        target.currency = price.currency;
      }
      if (/^(?:\$|€|£|USD|EUR|GBP|\d)/i.test(line)) {
        lineConsumedAsBooking = true;
      }
    }

    if (lineConsumedAsBooking) {
      continue;
    }

    const bulletMatch = BULLET_LINE_REGEX.exec(line);
    if (bulletMatch?.[1]) {
      const itemText = bulletMatch[1].trim();
      const withoutUrls = itemText.replace(URL_REGEX, "").trim();
      if (
        !itemText ||
        (withoutUrls.length === 0 && consumedUrls.has(trimUrlTrailingPunctuation(itemText)))
      ) {
        continue;
      }
      if (/^(?:confirmation|booking\s*ref|pnr|check-?in|check-?out)\b/i.test(itemText)) {
        continue;
      }
      if (withoutUrls.length > 0 && withoutUrls !== itemText) {
        // Bullet had a Google Maps URL alongside a label; avoid duplicating if already captured.
        const alreadyCaptured = rawStops.some((stop) => stop.url && itemText.includes(stop.url));
        if (alreadyCaptured) {
          continue;
        }
      }
      rawStops.push(makeDraftStop({ name: itemText }));
    }
  }

  // Deduplicate stops by normalized name + coordinate pair.
  const seenStops = new Set<string>();
  const stops: DraftStop[] = [];
  for (const stop of rawStops) {
    const key = `${stop.name.trim().toLowerCase()}|${stop.lat ?? ""}|${stop.lng ?? ""}`;
    if (!seenStops.has(key)) {
      seenStops.add(key);
      stops.push(stop);
    }
  }

  const validated = ExtractPayloadSchema.parse({ stops, bookings });
  return {
    source: "heuristic",
    stops: validated.stops,
    bookings: validated.bookings,
  };
}
