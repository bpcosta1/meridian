import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Compass,
  ExternalLink,
  Inbox,
  Loader2,
  Lock,
  MapPin,
  Moon,
  Sun,
} from "lucide-react";
import { useMemo, useState } from "react";
import { api, extractApiError } from "../../lib/api";
import { useTheme } from "../../lib/theme";
import {
  formatDateShort,
  formatMoney,
  type GeoRoute,
  getDayColor,
  type PublicTripStop,
  STOP_CATEGORY_META,
} from "../../lib/types";
import { EmptyState, GlassBadge, GlassButton, GlassPanel, GlassPill } from "../glass/primitives";
import { TripMap } from "../map/TripMap";

export interface PublicTripViewProps {
  shareToken: string;
  onNavigateHome: () => void;
}

function buildFallbackRoute(stops: PublicTripStop[]): GeoRoute | null {
  const coords = stops
    .filter(
      (s): s is PublicTripStop & { lat: number; lng: number } => s.lat !== null && s.lng !== null,
    )
    .map((s) => [s.lng, s.lat] as [number, number]);

  if (coords.length < 2) return null;

  return {
    mode: "walk",
    distanceMeters: 0,
    durationSeconds: 0,
    geometry: {
      type: "LineString",
      coordinates: coords,
    },
    legs: [],
    isFallback: true,
  };
}

export function PublicTripView({ shareToken, onNavigateHome }: PublicTripViewProps) {
  const { theme, toggleTheme } = useTheme();
  const [activeDayId, setActiveDayId] = useState<string | null | "all">("all");
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);

  const publicQuery = useQuery({
    queryKey: ["public-trip", shareToken],
    retry: false,
    queryFn: async () => {
      const { data, error, response } = await api.GET("/api/v1/public/trips/{shareToken}", {
        params: { path: { shareToken } },
      });
      if (!response.ok || error || !data) {
        const message =
          response.status === 404
            ? "This shared trip was not found or is no longer public."
            : extractApiError(error, "Unable to load shared trip");
        throw new Error(message);
      }
      return data;
    },
  });

  const sortedDays = useMemo(() => {
    if (!publicQuery.data) return [];
    return [...publicQuery.data.days].sort((a, b) => a.dayIndex - b.dayIndex);
  }, [publicQuery.data]);

  const daysById = useMemo(() => {
    const map = new Map<string, (typeof sortedDays)[number]>();
    for (const d of sortedDays) {
      map.set(d.id, d);
    }
    return map;
  }, [sortedDays]);

  const unscheduledStops = useMemo(() => {
    if (!publicQuery.data) return [];
    return publicQuery.data.stops
      .filter((s) => s.dayId === null)
      .sort((a, b) => a.position - b.position);
  }, [publicQuery.data]);

  const visibleStops = useMemo(() => {
    if (!publicQuery.data) return [];
    const all = publicQuery.data.stops;
    if (activeDayId === "all") {
      const dayOrder = new Map<string, number>();
      for (const d of sortedDays) {
        dayOrder.set(d.id, d.dayIndex);
      }
      return [...all].sort((a, b) => {
        const da = a.dayId ? (dayOrder.get(a.dayId) ?? 999) : 1000;
        const db = b.dayId ? (dayOrder.get(b.dayId) ?? 999) : 1000;
        if (da !== db) return da - db;
        return a.position - b.position;
      });
    }
    return all.filter((s) => s.dayId === activeDayId).sort((a, b) => a.position - b.position);
  }, [publicQuery.data, activeDayId, sortedDays]);

  const activeRoute = useMemo(() => {
    if (activeDayId === null || activeDayId === "all") return null;
    return buildFallbackRoute(visibleStops);
  }, [activeDayId, visibleStops]);

  if (publicQuery.isLoading) {
    return (
      <div className="flex h-full w-full items-center justify-center p-6">
        <GlassPanel className="flex items-center gap-3 px-6 py-4 text-sm">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--glass-accent)]" />
          <span>Loading shared itinerary...</span>
        </GlassPanel>
      </div>
    );
  }

  if (publicQuery.isError || !publicQuery.data) {
    return (
      <div className="flex h-full w-full items-center justify-center p-6">
        <div className="w-full max-w-md">
          <EmptyState
            icon={<Lock className="h-5 w-5" />}
            title="Shared trip unavailable"
            description={
              publicQuery.error instanceof Error
                ? publicQuery.error.message
                : "This trip link is private or no longer exists."
            }
            action={
              <GlassButton variant="primary" onClick={onNavigateHome}>
                <ArrowLeft className="h-4 w-4" />
                Open Meridian
              </GlassButton>
            }
          />
        </div>
      </div>
    );
  }

  const { trip, stops } = publicQuery.data;
  const center: [number, number] | null =
    trip.centerLng !== null && trip.centerLat !== null ? [trip.centerLng, trip.centerLat] : null;

  return (
    <div className="relative h-full w-full overflow-hidden">
      <TripMap
        center={center}
        zoom={trip.defaultZoom || 12}
        stops={stops}
        days={sortedDays}
        activeDayId={activeDayId}
        selectedStopId={selectedStopId}
        route={activeRoute}
        canEdit={false}
        onSelectStop={setSelectedStopId}
      />

      {/* Floating Header */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex flex-wrap items-start justify-between gap-2.5 p-3 sm:p-4">
        <GlassPill className="pointer-events-auto flex items-center gap-2.5 px-3 py-1.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-sky-400 to-sky-600 text-slate-950">
            <Compass className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h1 className="max-w-[220px] truncate text-xs font-semibold sm:max-w-xs sm:text-sm">
              {trip.title}
            </h1>
            <div className="flex items-center gap-2 text-[11px] text-[var(--glass-text-muted)]">
              {trip.destination ? <span className="truncate">{trip.destination}</span> : null}
              {trip.startDate ? (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  {formatDateShort(trip.startDate)}
                  {trip.endDate ? ` - ${formatDateShort(trip.endDate)}` : ""}
                </span>
              ) : null}
            </div>
          </div>
          <GlassBadge tone="accent">Read-only</GlassBadge>
        </GlassPill>

        <GlassPill className="pointer-events-auto flex items-center gap-1.5 px-2 py-1.5">
          <GlassButton
            size="sm"
            variant="ghost"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            className="h-8 w-8 rounded-full p-0"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </GlassButton>
          <GlassButton size="sm" variant="primary" onClick={onNavigateHome}>
            Open Meridian
          </GlassButton>
        </GlassPill>
      </header>

      {/* Left Floating Timeline Dock */}
      <aside className="pointer-events-none fixed inset-x-3 bottom-3 top-20 z-20 flex flex-col sm:right-auto sm:left-4 sm:w-[370px]">
        <GlassPanel className="pointer-events-auto flex max-h-full flex-col overflow-hidden p-3.5">
          {trip.subtitle ? (
            <p className="mb-2.5 text-xs text-[var(--glass-text-muted)]">{trip.subtitle}</p>
          ) : null}

          {/* Day Scrubber */}
          <div className="glass-scroll flex items-center gap-1 overflow-x-auto pb-2">
            <button
              type="button"
              onClick={() => setActiveDayId("all")}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition ${
                activeDayId === "all"
                  ? "bg-[var(--glass-bg-active)] text-[var(--glass-text)] ring-1 ring-sky-400/40"
                  : "text-[var(--glass-text-muted)] hover:bg-white/10"
              }`}
            >
              All ({stops.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveDayId(null)}
              className={`flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition ${
                activeDayId === null
                  ? "bg-[var(--glass-bg-active)] text-[var(--glass-text)] ring-1 ring-sky-400/40"
                  : "text-[var(--glass-text-muted)] hover:bg-white/10"
              }`}
            >
              <Inbox className="h-3 w-3" />
              Unscheduled ({unscheduledStops.length})
            </button>
            {sortedDays.map((day) => {
              const selected = activeDayId === day.id;
              return (
                <button
                  key={day.id}
                  type="button"
                  onClick={() => setActiveDayId(day.id)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                    selected
                      ? "bg-[var(--glass-bg-active)] text-[var(--glass-text)] ring-1 ring-sky-400/40"
                      : "text-[var(--glass-text-muted)] hover:bg-white/10"
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: getDayColor(day) }}
                  />
                  <span>Day {day.dayIndex + 1}</span>
                </button>
              );
            })}
          </div>

          {/* Timeline Cards */}
          <div className="glass-scroll mt-1 min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
            {visibleStops.length === 0 ? (
              <EmptyState
                icon={<MapPin className="h-5 w-5" />}
                title="No stops in this view"
                description="Select another day or view all stops in this shared trip."
              />
            ) : (
              visibleStops.map((stop) => {
                const day = stop.dayId ? daysById.get(stop.dayId) : null;
                const color = getDayColor(day);
                const catMeta = STOP_CATEGORY_META[stop.category] ?? STOP_CATEGORY_META.other;
                const isSelected = stop.id === selectedStopId;

                return (
                  <button
                    key={stop.id}
                    type="button"
                    onClick={() => setSelectedStopId(stop.id)}
                    className={`glass-card glass-card-interactive flex w-full items-start gap-2.5 p-3 text-left ${
                      isSelected ? "ring-1 ring-sky-400/70 bg-[var(--glass-bg-active)]" : ""
                    }`}
                  >
                    <span
                      className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-slate-950"
                      style={{ backgroundColor: color }}
                    >
                      {stop.dayId === null ? <MapPin className="h-3.5 w-3.5" /> : stop.position + 1}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-medium">{stop.name}</p>
                        {stop.visited ? (
                          <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        ) : null}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--glass-text-muted)]">
                        {day ? <span>Day {day.dayIndex + 1}</span> : <span>Unscheduled</span>}
                        <span style={{ color: catMeta.color }}>{catMeta.label}</span>
                        {stop.startTime ? (
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Clock className="h-3 w-3" />
                            {stop.startTime}
                          </span>
                        ) : null}
                        {stop.durationMinutes !== null ? (
                          <span className="tabular-nums">{stop.durationMinutes}m</span>
                        ) : null}
                        {stop.estimatedCostCents !== null ? (
                          <span className="tabular-nums">
                            {formatMoney(stop.estimatedCostCents, stop.currency ?? trip.currency)}
                          </span>
                        ) : null}
                      </div>

                      {stop.address ? (
                        <p className="mt-1 truncate text-[11px] text-[var(--glass-text-subtle)]">
                          {stop.address}
                        </p>
                      ) : null}

                      {stop.notes ? (
                        <p className="mt-1 line-clamp-2 text-[11px] text-[var(--glass-text-muted)]">
                          {stop.notes}
                        </p>
                      ) : null}

                      {stop.url ? (
                        <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-[var(--glass-accent)]">
                          <ExternalLink className="h-3 w-3" />
                          Website available
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </GlassPanel>
      </aside>
    </div>
  );
}
