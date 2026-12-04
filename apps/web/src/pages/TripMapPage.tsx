import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Inbox, Plus, Route as RouteIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { GlassPill } from "../components/glass/primitives";
import { useToast } from "../components/glass/Toast";
import { StopInspector } from "../components/itinerary/StopInspector";
import { TripMap } from "../components/map/TripMap";
import { api, extractApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useTripRealtime } from "../lib/realtime";
import {
  type Day,
  formatDistance,
  formatDuration,
  type GeoRoute,
  getDayColor,
  type Stop,
  type TripDetail,
} from "../lib/types";

export interface TripMapPageProps {
  tripId: string;
  searchQueryString: string;
  onNavigate: (path: string, replace?: boolean) => void;
}

function parseDayParam(searchStr: string): string | null | "all" {
  const params = new URLSearchParams(searchStr);
  const raw = params.get("day");
  if (!raw || raw === "all") return "all";
  if (raw === "inbox") return null;
  return raw;
}

export function TripMapPage({ tripId, searchQueryString, onNavigate }: TripMapPageProps) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { pushToast } = useToast();

  const [activeDayId, setActiveDayId] = useState<string | null | "all">(() =>
    parseDayParam(searchQueryString),
  );
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);

  useEffect(() => {
    setActiveDayId(parseDayParam(searchQueryString));
  }, [searchQueryString]);

  const tripDetailQuery = useQuery({
    queryKey: ["trip", tripId, "detail"],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/trips/{tripId}", {
        params: { path: { tripId } },
      });
      if (error || !data) throw new Error(extractApiError(error, "Failed to load trip"));
      return data as TripDetail;
    },
  });

  const daysQuery = useQuery({
    queryKey: ["trip", tripId, "days"],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/trips/{tripId}/days", {
        params: { path: { tripId } },
      });
      if (error || !data) throw new Error(extractApiError(error, "Failed to load days"));
      return data.days as Day[];
    },
  });

  const stopsQuery = useQuery({
    queryKey: ["trip", tripId, "stops"],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/trips/{tripId}/stops", {
        params: { path: { tripId } },
      });
      if (error || !data) throw new Error(extractApiError(error, "Failed to load stops"));
      return data.stops as Stop[];
    },
  });

  const activeTrip = tripDetailQuery.data ?? null;
  const days = useMemo(
    () => [...(daysQuery.data ?? [])].sort((a, b) => a.dayIndex - b.dayIndex),
    [daysQuery.data],
  );
  const stops = stopsQuery.data ?? [];

  useTripRealtime(tripId, Boolean(user));

  const myMembership = useMemo(() => {
    if (!activeTrip || !user) return null;
    return activeTrip.members.find((m) => m.userId === user.id) ?? null;
  }, [activeTrip, user]);

  const canEdit = myMembership?.role === "owner" || myMembership?.role === "editor";
  const inboxCount = useMemo(() => stops.filter((s) => s.dayId === null).length, [stops]);
  const selectedStop = useMemo(
    () => stops.find((s) => s.id === selectedStopId) ?? null,
    [stops, selectedStopId],
  );

  const activeDayGeoStops = useMemo(() => {
    if (!activeDayId || activeDayId === "all") return [];
    return stops
      .filter((s) => s.dayId === activeDayId && s.lat !== null && s.lng !== null)
      .sort((a, b) => a.position - b.position);
  }, [stops, activeDayId]);

  const routeMode = useMemo<"walk" | "drive" | "bike">(() => {
    const first = activeDayGeoStops[0]?.transportModeToNext;
    if (first === "drive" || first === "bike") return first;
    return "walk";
  }, [activeDayGeoStops]);

  const routeQuery = useQuery({
    queryKey: [
      "trip",
      tripId,
      "route",
      activeDayId,
      routeMode,
      activeDayGeoStops.map((s) => `${s.id}:${s.lat}:${s.lng}`).join("|"),
    ],
    enabled: activeDayGeoStops.length >= 2,
    retry: false,
    queryFn: async () => {
      const { data, error } = await api.POST("/api/v1/geo/route", {
        body: {
          mode: routeMode,
          waypoints: activeDayGeoStops.map((s) => ({ lat: s.lat!, lng: s.lng! })),
        },
      });
      if (error || !data) return null;
      return data as GeoRoute;
    },
  });

  async function handleAddDay() {
    if (!canEdit) return;
    const nextIndex = days.length;
    const lastDay = days[days.length - 1];
    let nextDate: string | undefined;
    if (lastDay?.date) {
      const d = new Date(`${lastDay.date}T12:00:00Z`);
      if (!Number.isNaN(d.getTime())) {
        d.setUTCDate(d.getUTCDate() + 1);
        nextDate = d.toISOString().slice(0, 10);
      }
    }
    const { data, error } = await api.POST("/api/v1/trips/{tripId}/days", {
      params: { path: { tripId } },
      body: {
        title: `Day ${nextIndex + 1}`,
        date: nextDate,
        dayIndex: nextIndex,
      },
    });
    if (error || !data) {
      pushToast(extractApiError(error, "Failed to add day"), "error");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["trip", tripId, "days"] });
    await queryClient.invalidateQueries({ queryKey: ["trips"] });
    setActiveDayId(data.day.id);
    pushToast(`Added ${data.day.title || `Day ${nextIndex + 1}`}`, "success");
  }

  async function handleDropPin(coords: { lat: number; lng: number }) {
    if (!canEdit) return;
    let name = `Pinned Stop (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`;
    let address: string | undefined;
    let category: Stop["category"] = "other";

    try {
      const { data } = await api.GET("/api/v1/geo/reverse", {
        params: { query: { lat: coords.lat, lng: coords.lng } },
      });
      if (data?.place) {
        if (data.place.name) name = data.place.name;
        if (data.place.address) address = data.place.address;
        if (data.place.category) category = data.place.category as Stop["category"];
      }
    } catch {
      // Fall back cleanly to coordinate label.
    }

    const targetDayId = activeDayId === "all" ? null : activeDayId;
    const { data, error } = await api.POST("/api/v1/trips/{tripId}/stops", {
      params: { path: { tripId } },
      body: {
        dayId: targetDayId,
        name,
        address,
        category,
        lat: coords.lat,
        lng: coords.lng,
      },
    });
    if (error || !data) {
      pushToast(extractApiError(error, "Failed to drop stop"), "error");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["trip", tripId, "stops"] });
    await queryClient.invalidateQueries({ queryKey: ["trips"] });
    setSelectedStopId(data.stop.id);
    pushToast(`Pinned "${data.stop.name}"`, "success");
  }

  const mapCenter: [number, number] | null = useMemo(() => {
    if (activeTrip?.trip.centerLng != null && activeTrip?.trip.centerLat != null) {
      return [activeTrip.trip.centerLng, activeTrip.trip.centerLat];
    }
    const geoStop = stops.find((s) => s.lng !== null && s.lat !== null);
    if (geoStop && geoStop.lng !== null && geoStop.lat !== null) {
      return [geoStop.lng, geoStop.lat];
    }
    return null;
  }, [activeTrip, stops]);

  return (
    <div className="relative h-screen w-screen overflow-hidden">
      <div className="fixed inset-0 z-0">
        <TripMap
          center={mapCenter}
          zoom={activeTrip?.trip.defaultZoom ?? 12}
          stops={stops}
          days={days}
          activeDayId={activeDayId}
          selectedStopId={selectedStopId}
          route={routeQuery.data ?? null}
          canEdit={canEdit}
          onSelectStop={setSelectedStopId}
          onDropPin={handleDropPin}
        />
      </div>

      {/* Floating Liquid Glass Map Chrome */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex flex-col gap-2 p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate(`/trips/${tripId}`)}
              aria-label="Back to trip"
              className="liquid-chrome flex h-10 w-10 items-center justify-center rounded-full text-[var(--glass-text)]"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>

            <GlassPill className="flex items-center gap-2 px-3.5 py-2">
              <span className="max-w-[180px] truncate text-xs font-semibold sm:max-w-[260px]">
                {activeTrip?.trip.title || "Trip Map"}
              </span>
              {routeQuery.data ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--glass-accent-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--travel-accent)]">
                  <RouteIcon className="h-3 w-3" />
                  {formatDistance(routeQuery.data.distanceMeters)} -{" "}
                  {formatDuration(routeQuery.data.durationSeconds)}
                </span>
              ) : null}
            </GlassPill>
          </div>
        </div>

        <div className="pointer-events-auto flex max-w-full items-center self-start overflow-x-auto rounded-full liquid-chrome px-1.5 py-1">
          <button
            type="button"
            onClick={() => setActiveDayId("all")}
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
              activeDayId === "all"
                ? "bg-[var(--ink-primary)] text-[var(--ink-fg)]"
                : "text-[var(--glass-text-muted)] hover:text-[var(--glass-text)]"
            }`}
          >
            All
          </button>

          <button
            type="button"
            onClick={() => setActiveDayId(null)}
            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
              activeDayId === null
                ? "bg-[var(--ink-primary)] text-[var(--ink-fg)]"
                : "text-[var(--glass-text-muted)] hover:text-[var(--glass-text)]"
            }`}
          >
            <Inbox className="h-3 w-3" />
            Inbox ({inboxCount})
          </button>

          {days.map((day) => {
            const selected = activeDayId === day.id;
            const color = getDayColor(day);
            return (
              <button
                key={day.id}
                type="button"
                onClick={() => setActiveDayId(day.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  selected
                    ? "bg-[var(--ink-primary)] text-[var(--ink-fg)]"
                    : "text-[var(--glass-text-muted)] hover:text-[var(--glass-text)]"
                }`}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
                <span>Day {day.dayIndex + 1}</span>
              </button>
            );
          })}

          {canEdit ? (
            <button
              type="button"
              onClick={() => {
                void handleAddDay();
              }}
              aria-label="Add Day"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--travel-accent)] transition hover:bg-[var(--glass-bg-hover)]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </header>

      {/* Selected Stop Inspector Drawer */}
      {activeTrip && selectedStop ? (
        <aside className="fixed right-3 bottom-3 left-3 z-30 max-h-[68vh] overflow-y-auto md:top-24 md:bottom-4 md:left-auto md:max-h-none md:w-[370px]">
          <StopInspector
            tripId={tripId}
            stop={selectedStop}
            days={days}
            currency={activeTrip.trip.currency}
            canEdit={canEdit}
            onClose={() => setSelectedStopId(null)}
            onDeleted={() => setSelectedStopId(null)}
          />
        </aside>
      ) : null}
    </div>
  );
}
