import { useQueries, useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Bed,
  Bookmark,
  Calendar,
  Car,
  Check,
  Copy,
  Eye,
  EyeOff,
  MapPin,
  Plane,
  Ticket,
  Train,
  Utensils,
} from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { EmptyState, GlassBadge, GlassButton } from "../components/glass/primitives";
import { useToast } from "../components/glass/Toast";
import { api, extractApiError } from "../lib/api";
import {
  BOOKING_TYPE_LABELS,
  type Booking,
  type BookingType,
  formatDateTimeShort,
  formatMoney,
  type TripListItem,
} from "../lib/types";

export interface GlobalWalletPageProps {
  onNavigate: (path: string) => void;
}

function getBookingIcon(type: BookingType): ReactNode {
  switch (type) {
    case "flight":
      return <Plane className="h-4 w-4" />;
    case "hotel":
      return <Bed className="h-4 w-4" />;
    case "train":
      return <Train className="h-4 w-4" />;
    case "car":
      return <Car className="h-4 w-4" />;
    case "restaurant":
      return <Utensils className="h-4 w-4" />;
    case "ticket":
      return <Ticket className="h-4 w-4" />;
    default:
      return <Bookmark className="h-4 w-4" />;
  }
}

export function GlobalWalletPage({ onNavigate }: GlobalWalletPageProps) {
  const { pushToast } = useToast();

  const [selectedTripId, setSelectedTripId] = useState<string>("all");
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const tripsQuery = useQuery({
    queryKey: ["trips"],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/trips");
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to load trips"));
      }
      return data.trips as TripListItem[];
    },
  });

  const activeTrips = useMemo(
    () => (tripsQuery.data ?? []).filter((t) => t.archivedAt === null),
    [tripsQuery.data],
  );

  const bookingQueries = useQueries({
    queries: activeTrips.map((trip) => ({
      queryKey: ["trip", trip.id, "bookings"],
      queryFn: async () => {
        const { data, error } = await api.GET("/api/v1/trips/{tripId}/bookings", {
          params: { path: { tripId: trip.id } },
        });
        if (error || !data) {
          throw new Error(extractApiError(error, "Failed to load bookings"));
        }
        return data.bookings as Booking[];
      },
    })),
  });

  const isLoading = tripsQuery.isLoading || bookingQueries.some((q) => q.isLoading);

  const entries = useMemo(() => {
    const items: Array<{ trip: TripListItem; booking: Booking }> = [];
    activeTrips.forEach((trip, idx) => {
      const bookings = bookingQueries[idx]?.data ?? [];
      for (const booking of bookings) {
        items.push({ trip, booking });
      }
    });
    return items.sort((a, b) => {
      const ta = a.booking.startsAt
        ? new Date(a.booking.startsAt).getTime()
        : Number.MAX_SAFE_INTEGER;
      const tb = b.booking.startsAt
        ? new Date(b.booking.startsAt).getTime()
        : Number.MAX_SAFE_INTEGER;
      return ta - tb;
    });
  }, [activeTrips, bookingQueries]);

  const countsByTrip = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of entries) {
      map.set(item.trip.id, (map.get(item.trip.id) ?? 0) + 1);
    }
    return map;
  }, [entries]);

  const visibleEntries = useMemo(() => {
    if (selectedTripId === "all") return entries;
    return entries.filter((entry) => entry.trip.id === selectedTripId);
  }, [entries, selectedTripId]);

  function toggleReveal(bookingId: string) {
    setRevealedIds((prev) => ({ ...prev, [bookingId]: !prev[bookingId] }));
  }

  async function copyConfirmationCode(bookingId: string, code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(bookingId);
      pushToast("Confirmation code copied", "success");
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === bookingId ? null : cur));
      }, 2000);
    } catch {
      pushToast("Could not copy to clipboard", "error");
    }
  }

  return (
    <div className="min-h-screen w-full bg-[var(--bg-canvas)] px-4 pt-8 pb-32 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--glass-text-subtle)]">
            Cross-Trip Vault
          </p>
          <h1 className="editorial-serif text-3xl font-medium tracking-tight sm:text-4xl">
            Travel Wallet
          </h1>
          <p className="text-sm text-[var(--glass-text-muted)]">
            Encrypted confirmation codes, flight records, and reservations across all active trips.
          </p>
        </header>

        {/* Trip Filter Chips */}
        {activeTrips.length > 0 ? (
          <div className="glass-no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedTripId("all")}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                selectedTripId === "all"
                  ? "border-transparent bg-[var(--ink-primary)] text-[var(--ink-fg)] shadow-sm"
                  : "border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--glass-text-muted)] hover:border-[var(--card-border-strong)] hover:text-[var(--glass-text)]"
              }`}
            >
              All Trips ({entries.length})
            </button>
            {activeTrips.map((trip) => {
              const count = countsByTrip.get(trip.id) ?? 0;
              const active = selectedTripId === trip.id;
              return (
                <button
                  key={trip.id}
                  type="button"
                  onClick={() => setSelectedTripId(trip.id)}
                  className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "border-transparent bg-[var(--ink-primary)] text-[var(--ink-fg)] shadow-sm"
                      : "border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--glass-text-muted)] hover:border-[var(--card-border-strong)] hover:text-[var(--glass-text)]"
                  }`}
                >
                  {trip.title} ({count})
                </button>
              );
            })}
          </div>
        ) : null}

        {/* Bookings List */}
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((idx) => (
              <div key={idx} className="glass-card h-32 animate-pulse bg-[var(--card-bg-subtle)]" />
            ))}
          </div>
        ) : visibleEntries.length === 0 ? (
          <EmptyState
            icon={<Ticket className="h-5 w-5" />}
            title={selectedTripId === "all" ? "No bookings yet" : "No bookings in this trip"}
            description="Open a trip's Wallet tab or use Paste Anything to add flights, hotels, trains, and tickets."
            action={
              selectedTripId !== "all" ? (
                <GlassButton
                  variant="primary"
                  onClick={() => onNavigate(`/trips/${selectedTripId}`)}
                >
                  Open Trip Wallet
                </GlassButton>
              ) : (
                <GlassButton variant="primary" onClick={() => onNavigate("/")}>
                  View Trips
                </GlassButton>
              )
            }
          />
        ) : (
          <div className="space-y-3.5">
            {visibleEntries.map(({ trip, booking }) => {
              const revealed = Boolean(revealedIds[booking.id]);
              const displayCurrency = booking.currency || trip.currency;

              return (
                <article key={booking.id} className="glass-card space-y-3 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--glass-accent-border)] bg-[var(--glass-accent-bg)] text-[var(--glass-accent)]">
                          {getBookingIcon(booking.type)}
                        </span>
                        <h2 className="truncate text-sm font-semibold sm:text-base">
                          {booking.title}
                        </h2>
                        <GlassBadge tone="accent">{BOOKING_TYPE_LABELS[booking.type]}</GlassBadge>
                        {booking.provider ? (
                          <GlassBadge tone="neutral">{booking.provider}</GlassBadge>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--glass-text-muted)]">
                        {booking.startsAt ? (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5 text-[var(--glass-text-subtle)]" />
                            {formatDateTimeShort(booking.startsAt)}
                            {booking.endsAt ? ` - ${formatDateTimeShort(booking.endsAt)}` : ""}
                            {booking.timezone ? ` (${booking.timezone})` : ""}
                          </span>
                        ) : null}
                        {booking.locationName ? (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-[var(--glass-text-subtle)]" />
                            {booking.locationName}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      {booking.priceCents !== null ? (
                        <GlassBadge tone="success">
                          {formatMoney(booking.priceCents, displayCurrency)}
                        </GlassBadge>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => onNavigate(`/trips/${trip.id}`)}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--card-border)] bg-[var(--card-bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--glass-text)] transition hover:border-[var(--card-border-strong)]"
                      >
                        <span className="max-w-[160px] truncate">{trip.title}</span>
                        <ArrowRight className="h-3 w-3 shrink-0 text-[var(--glass-accent)]" />
                      </button>
                    </div>
                  </div>

                  {booking.confirmationCode ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg-subtle)] px-3.5 py-2.5">
                      <div className="min-w-0">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--glass-text-subtle)]">
                          Confirmation Code
                        </span>
                        <code className="font-mono text-xs font-semibold tracking-wider text-[var(--glass-text)]">
                          {revealed
                            ? booking.confirmationCode
                            : "*".repeat(
                                Math.min(12, Math.max(6, booking.confirmationCode.length)),
                              )}
                        </code>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <GlassButton
                          size="sm"
                          variant="ghost"
                          onClick={() => toggleReveal(booking.id)}
                          aria-label={
                            revealed ? "Hide confirmation code" : "Reveal confirmation code"
                          }
                        >
                          {revealed ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" />
                              Hide
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5" />
                              Reveal
                            </>
                          )}
                        </GlassButton>
                        <GlassButton
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            copyConfirmationCode(booking.id, booking.confirmationCode ?? "")
                          }
                          aria-label="Copy confirmation code"
                        >
                          {copiedId === booking.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-[var(--glass-success)]" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              Copy
                            </>
                          )}
                        </GlassButton>
                      </div>
                    </div>
                  ) : null}

                  {booking.notes ? (
                    <p className="whitespace-pre-wrap text-xs leading-relaxed text-[var(--glass-text-muted)]">
                      {booking.notes}
                    </p>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
