import type { components } from "@meridian/contracts";

export type Schema<K extends keyof components["schemas"]> = components["schemas"][K];

export type UserProfile = Schema<"UserProfile">;
export type MetaResponse = Schema<"MetaResponse">;
export type AdminSettings = Schema<"AdminSettings">;
export type ApiKey = Schema<"ApiKey">;
export type Trip = Schema<"Trip">;
export type TripListItem = Schema<"TripListItem">;
export type TripDetail = Schema<"TripDetailResponse">;
export type TripMemberSummary = Schema<"TripMemberSummary">;
export type PublicTripResponse = Schema<"PublicTripResponse">;
export type PublicTripStop = Schema<"PublicTripStop">;
export type Day = Schema<"Day">;
export type Stop = Schema<"Stop">;
export type Booking = Schema<"Booking">;
export type Expense = Schema<"Expense">;
export type ExpenseSplit = Schema<"ExpenseSplit">;
export type ExpenseSummary = Schema<"ExpenseSummaryResponse">;
export type Checklist = Schema<"Checklist">;
export type ChecklistItem = Schema<"ChecklistItem">;
export type Attachment = Schema<"Attachment">;
export type CollaboratorMember = Schema<"CollaboratorMember">;
export type TripInvite = Schema<"TripInvite">;
export type GeoPlace = Schema<"GeoPlace">;
export type GeoRoute = Schema<"RouteResponse">;
export type WeatherDay = Schema<"WeatherDay">;
export type IngestResponse = Schema<"IngestResponse">;
export type DraftStop = Schema<"DraftStop">;
export type DraftBooking = Schema<"DraftBooking">;

export type StopCategory = Stop["category"];
export type TransportMode = Stop["transportModeToNext"];
export type BookingType = Booking["type"];
export type ExpenseCategory = Expense["category"];

export const DAY_PALETTE = [
  "#38bdf8",
  "#a78bfa",
  "#34d399",
  "#fb923c",
  "#f472b6",
  "#facc15",
  "#2dd4bf",
  "#60a5fa",
];

export function getDayColor(day: Pick<Day, "dayIndex" | "color"> | null | undefined): string {
  if (!day) return "#94a3b8";
  if (day.color) return day.color;
  return DAY_PALETTE[day.dayIndex % DAY_PALETTE.length] ?? "#38bdf8";
}

export const STOP_CATEGORY_META: Record<StopCategory, { label: string; color: string }> = {
  sight: { label: "Sight", color: "#38bdf8" },
  food: { label: "Food", color: "#fb923c" },
  cafe: { label: "Cafe", color: "#f59e0b" },
  stay: { label: "Stay", color: "#a78bfa" },
  transit: { label: "Transit", color: "#60a5fa" },
  activity: { label: "Activity", color: "#34d399" },
  shopping: { label: "Shopping", color: "#f472b6" },
  nightlife: { label: "Nightlife", color: "#c084fc" },
  other: { label: "Place", color: "#94a3b8" },
};

export const BOOKING_TYPE_LABELS: Record<BookingType, string> = {
  flight: "Flight",
  hotel: "Hotel / Stay",
  train: "Train",
  car: "Car Rental",
  restaurant: "Dining",
  ticket: "Ticket",
  other: "Other",
};

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  lodging: "Lodging",
  food: "Food & Drink",
  transit: "Transit",
  activities: "Activities",
  shopping: "Shopping",
  other: "Other",
};

export function formatMoney(cents: number, currency = "USD"): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(cents / 100);
  } catch {
    return `${currency} ${(cents / 100).toFixed(2)}`;
  }
}

export function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatDuration(seconds: number): string {
  const mins = Math.round(seconds / 60);
  if (mins < 60) {
    return `${Math.max(1, mins)} min`;
  }
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

export function formatDateShort(dateStr: string | null | undefined): string {
  if (!dateStr) return "";
  const parsed = new Date(`${dateStr.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function formatDateTimeShort(iso: string | null | undefined): string {
  if (!iso) return "";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
