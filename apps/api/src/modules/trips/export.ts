import type { stops, tripDays, trips } from "../../db/schema";

export interface ExportBookingItem {
  id: string;
  tripId: string;
  dayId: string | null;
  stopId: string | null;
  type: string;
  title: string;
  provider: string | null;
  confirmationCode: string | null;
  startsAt: string | null;
  endsAt: string | null;
  timezone: string | null;
  locationName: string | null;
  lat: number | null;
  lng: number | null;
  priceCents: number | null;
  currency: string | null;
  notes: string | null;
  metadata: Record<string, unknown>;
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
}

export function escapeIcs(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function sanitizeExportFilename(title: string, extension: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return `${slug || "trip"}.${extension}`;
}

function foldIcsLine(line: string): string {
  if (line.length <= 75) {
    return line;
  }
  const parts: string[] = [line.slice(0, 75)];
  let idx = 75;
  while (idx < line.length) {
    parts.push(` ${line.slice(idx, idx + 74)}`);
    idx += 74;
  }
  return parts.join("\r\n");
}

function formatUtcTimestamp(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getUTCFullYear()}` +
    `${pad(d.getUTCMonth() + 1)}` +
    `${pad(d.getUTCDate())}T` +
    `${pad(d.getUTCHours())}` +
    `${pad(d.getUTCMinutes())}` +
    `${pad(d.getUTCSeconds())}Z`
  );
}

function parseYyyyMmDd(dateStr: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ms = Date.UTC(year, month - 1, day);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return ms;
}

function formatCompactDateFromMs(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
}

function formatFloatingDateTimeFromMs(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getUTCFullYear()}` +
    `${pad(d.getUTCMonth() + 1)}` +
    `${pad(d.getUTCDate())}T` +
    `${pad(d.getUTCHours())}` +
    `${pad(d.getUTCMinutes())}` +
    `${pad(d.getUTCSeconds())}`
  );
}

export function buildIcsExport(input: {
  trip: typeof trips.$inferSelect;
  days: Array<typeof tripDays.$inferSelect>;
  stops: Array<typeof stops.$inferSelect>;
  bookings: ExportBookingItem[];
}): string {
  const { trip, days, stops: stopRows, bookings: bookingRows } = input;
  const dtStamp = formatUtcTimestamp(Date.now());
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Meridian//Trip Planner//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    foldIcsLine(`X-WR-CALNAME:${escapeIcs(trip.title)}`),
  ];

  const dayMap = new Map(days.map((d) => [d.id, d]));

  for (const day of days) {
    if (!day.date) continue;
    const startMs = parseYyyyMmDd(day.date);
    if (startMs === null) continue;
    const endMs = startMs + 86_400_000;
    const summary = day.title?.trim() || `Day ${day.dayIndex + 1}`;
    lines.push("BEGIN:VEVENT");
    lines.push(foldIcsLine(`UID:day-${day.id}@meridian`));
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`DTSTART;VALUE=DATE:${formatCompactDateFromMs(startMs)}`);
    lines.push(`DTEND;VALUE=DATE:${formatCompactDateFromMs(endMs)}`);
    lines.push(foldIcsLine(`SUMMARY:${escapeIcs(summary)}`));
    if (day.notes) {
      lines.push(foldIcsLine(`DESCRIPTION:${escapeIcs(day.notes)}`));
    }
    lines.push("END:VEVENT");
  }

  for (const stop of stopRows) {
    const day = stop.dayId ? dayMap.get(stop.dayId) : undefined;
    const baseDate = day?.date ?? trip.startDate;
    const durationMinutes =
      stop.durationMinutes && stop.durationMinutes > 0 ? stop.durationMinutes : 60;

    let dtStartLine: string | null = null;
    let dtEndLine: string | null = null;

    if (baseDate) {
      const baseMs = parseYyyyMmDd(baseDate);
      if (baseMs !== null) {
        const timeMatch = stop.startTime
          ? /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(stop.startTime.trim())
          : null;
        if (timeMatch) {
          const hh = Number(timeMatch[1]);
          const mm = Number(timeMatch[2]);
          const ss = Number(timeMatch[3] ?? "0");
          const startMs = baseMs + (hh * 3600 + mm * 60 + ss) * 1000;
          const endMs = startMs + durationMinutes * 60 * 1000;
          dtStartLine = `DTSTART:${formatFloatingDateTimeFromMs(startMs)}`;
          dtEndLine = `DTEND:${formatFloatingDateTimeFromMs(endMs)}`;
        } else if (stop.startTime) {
          const parsedIso = Date.parse(stop.startTime);
          if (!Number.isNaN(parsedIso)) {
            dtStartLine = `DTSTART:${formatUtcTimestamp(parsedIso)}`;
            dtEndLine = `DTEND:${formatUtcTimestamp(parsedIso + durationMinutes * 60 * 1000)}`;
          }
        }

        if (!dtStartLine) {
          dtStartLine = `DTSTART;VALUE=DATE:${formatCompactDateFromMs(baseMs)}`;
          dtEndLine = `DTEND;VALUE=DATE:${formatCompactDateFromMs(baseMs + 86_400_000)}`;
        }
      }
    } else if (stop.startTime) {
      const parsedIso = Date.parse(stop.startTime);
      if (!Number.isNaN(parsedIso)) {
        dtStartLine = `DTSTART:${formatUtcTimestamp(parsedIso)}`;
        dtEndLine = `DTEND:${formatUtcTimestamp(parsedIso + durationMinutes * 60 * 1000)}`;
      }
    }

    if (!dtStartLine || !dtEndLine) continue;

    lines.push("BEGIN:VEVENT");
    lines.push(foldIcsLine(`UID:stop-${stop.id}@meridian`));
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(dtStartLine);
    lines.push(dtEndLine);
    lines.push(foldIcsLine(`SUMMARY:${escapeIcs(stop.name)}`));
    if (stop.address) {
      lines.push(foldIcsLine(`LOCATION:${escapeIcs(stop.address)}`));
    }
    if (stop.notes) {
      lines.push(foldIcsLine(`DESCRIPTION:${escapeIcs(stop.notes)}`));
    }
    if (stop.lat !== null && stop.lng !== null) {
      lines.push(`GEO:${stop.lat};${stop.lng}`);
    }
    lines.push("END:VEVENT");
  }

  for (const booking of bookingRows) {
    if (!booking.startsAt) continue;

    let dtStartLine: string | null = null;
    let dtEndLine: string | null = null;

    const startDateOnly = parseYyyyMmDd(booking.startsAt);
    if (startDateOnly !== null) {
      const endDateOnly = booking.endsAt ? parseYyyyMmDd(booking.endsAt) : null;
      const endMs =
        endDateOnly !== null && endDateOnly > startDateOnly
          ? endDateOnly + 86_400_000
          : startDateOnly + 86_400_000;
      dtStartLine = `DTSTART;VALUE=DATE:${formatCompactDateFromMs(startDateOnly)}`;
      dtEndLine = `DTEND;VALUE=DATE:${formatCompactDateFromMs(endMs)}`;
    } else {
      const startMs = Date.parse(booking.startsAt);
      if (!Number.isNaN(startMs)) {
        const parsedEnd = booking.endsAt ? Date.parse(booking.endsAt) : Number.NaN;
        const endMs =
          !Number.isNaN(parsedEnd) && parsedEnd > startMs ? parsedEnd : startMs + 3_600_000;
        dtStartLine = `DTSTART:${formatUtcTimestamp(startMs)}`;
        dtEndLine = `DTEND:${formatUtcTimestamp(endMs)}`;
      }
    }

    if (!dtStartLine || !dtEndLine) continue;

    const summary = booking.provider ? `${booking.title} (${booking.provider})` : booking.title;
    const descParts: string[] = [];
    if (booking.confirmationCode) {
      descParts.push(`Confirmation: ${booking.confirmationCode}`);
    }
    if (booking.notes) {
      descParts.push(booking.notes);
    }

    lines.push("BEGIN:VEVENT");
    lines.push(foldIcsLine(`UID:booking-${booking.id}@meridian`));
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(dtStartLine);
    lines.push(dtEndLine);
    lines.push(foldIcsLine(`SUMMARY:${escapeIcs(summary)}`));
    if (booking.locationName) {
      lines.push(foldIcsLine(`LOCATION:${escapeIcs(booking.locationName)}`));
    }
    if (descParts.length > 0) {
      lines.push(foldIcsLine(`DESCRIPTION:${escapeIcs(descParts.join("\n"))}`));
    }
    if (booking.lat !== null && booking.lng !== null) {
      lines.push(`GEO:${booking.lat};${booking.lng}`);
    }
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}

export function buildGpxExport(input: {
  trip: typeof trips.$inferSelect;
  days: Array<typeof tripDays.$inferSelect>;
  stops: Array<typeof stops.$inferSelect>;
}): string {
  const { trip, days, stops: stopRows } = input;
  const dayIndexById = new Map(days.map((d) => [d.id, d.dayIndex]));

  const geoStops = stopRows
    .filter((s): s is typeof s & { lat: number; lng: number } => s.lat !== null && s.lng !== null)
    .sort((a, b) => {
      const dayA = a.dayId
        ? (dayIndexById.get(a.dayId) ?? Number.MAX_SAFE_INTEGER)
        : Number.MAX_SAFE_INTEGER;
      const dayB = b.dayId
        ? (dayIndexById.get(b.dayId) ?? Number.MAX_SAFE_INTEGER)
        : Number.MAX_SAFE_INTEGER;
      if (dayA !== dayB) return dayA - dayB;
      return a.position - b.position;
    });

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="Meridian" xmlns="http://www.topografix.com/GPX/1/1">',
    "  <metadata>",
    `    <name>${escapeXml(trip.title)}</name>`,
  ];

  if (trip.subtitle || trip.destination) {
    const desc = [trip.destination, trip.subtitle].filter(Boolean).join(" - ");
    lines.push(`    <desc>${escapeXml(desc)}</desc>`);
  }
  lines.push("  </metadata>");

  for (const stop of geoStops) {
    lines.push(`  <wpt lat="${stop.lat}" lon="${stop.lng}">`);
    lines.push(`    <name>${escapeXml(stop.name)}</name>`);
    const desc = [stop.address, stop.notes].filter(Boolean).join(" - ");
    if (desc) {
      lines.push(`    <desc>${escapeXml(desc)}</desc>`);
    }
    lines.push(`    <type>${escapeXml(stop.category)}</type>`);
    lines.push("  </wpt>");
  }

  lines.push("  <trk>");
  lines.push(`    <name>${escapeXml(trip.title)}</name>`);
  lines.push("    <trkseg>");
  for (const stop of geoStops) {
    lines.push(`      <trkpt lat="${stop.lat}" lon="${stop.lng}">`);
    lines.push(`        <name>${escapeXml(stop.name)}</name>`);
    lines.push("      </trkpt>");
  }
  lines.push("    </trkseg>");
  lines.push("  </trk>");
  lines.push("</gpx>");

  return `${lines.join("\n")}\n`;
}
