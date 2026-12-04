import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Calendar,
  Check,
  CloudSun,
  Compass,
  Copy,
  Download,
  Inbox,
  Loader2,
  Map as MapIcon,
  MapPin,
  Plus,
  Route as RouteIcon,
  Share2,
  Sparkles,
  Ticket,
  Users,
  Wallet,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { BudgetTab } from "../components/budget/BudgetTab";
import { EmptyState, GlassBadge, GlassButton } from "../components/glass/primitives";
import { useToast } from "../components/glass/Toast";
import { SmartIngestModal } from "../components/ingest/SmartIngestModal";
import { ItineraryTab } from "../components/itinerary/ItineraryTab";
import { StopInspector } from "../components/itinerary/StopInspector";
import { ListsTab } from "../components/lists/ListsTab";
import { ShareCollaboratorsModal } from "../components/trips/ShareCollaboratorsModal";
import { WalletTab } from "../components/wallet/WalletTab";
import { api, exportTripUrl, extractApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { coverUrlForTrip } from "../lib/covers";
import { useTripRealtime } from "../lib/realtime";
import {
  type Booking,
  type Day,
  formatDateShort,
  formatDistance,
  formatDuration,
  formatMoney,
  type GeoRoute,
  getDayColor,
  type Stop,
  type TripDetail,
  type WeatherDay,
} from "../lib/types";

type DetailTab = "overview" | "itinerary" | "wallet" | "budget" | "lists";

export interface TripDetailPageProps {
  tripId: string;
  searchQueryString: string;
  onNavigate: (path: string, replace?: boolean) => void;
}

function getInitialTab(searchStr: string): DetailTab {
  const params = new URLSearchParams(searchStr);
  const t = params.get("tab");
  if (t === "itinerary" || t === "wallet" || t === "budget" || t === "lists") {
    return t;
  }
  return "overview";
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || "TR";
}

export function TripDetailPage({ tripId, searchQueryString, onNavigate }: TripDetailPageProps) {
  const queryClient = useQueryClient();
  const { user, meta } = useAuth();
  const { pushToast } = useToast();

  const [activeTab, setActiveTab] = useState<DetailTab>(() => getInitialTab(searchQueryString));
  const [activeDayId, setActiveDayId] = useState<string | null | "all">("all");
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);
  const [ingestOpen, setIngestOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    setActiveTab(getInitialTab(searchQueryString));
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

  const bookingsQuery = useQuery({
    queryKey: ["trip", tripId, "bookings"],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/trips/{tripId}/bookings", {
        params: { path: { tripId } },
      });
      if (error || !data) throw new Error(extractApiError(error, "Failed to load bookings"));
      return data.bookings as Booking[];
    },
  });

  const activeTrip = tripDetailQuery.data ?? null;
  const days = useMemo(
    () => [...(daysQuery.data ?? [])].sort((a, b) => a.dayIndex - b.dayIndex),
    [daysQuery.data],
  );
  const stops = stopsQuery.data ?? [];
  const bookings = bookingsQuery.data ?? [];

  useEffect(() => {
    setSelectedStopId(null);
    setActiveDayId("all");
  }, [tripId]);

  useEffect(() => {
    if (activeDayId && activeDayId !== "all" && !days.some((d) => d.id === activeDayId)) {
      setActiveDayId("all");
    }
  }, [days, activeDayId]);

  const { connected: wsConnected, presence } = useTripRealtime(tripId, Boolean(user));

  const myMembership = useMemo(() => {
    if (!activeTrip || !user) return null;
    return activeTrip.members.find((m) => m.userId === user.id) ?? null;
  }, [activeTrip, user]);

  const canEdit = myMembership?.role === "owner" || myMembership?.role === "editor";
  const isOwner = myMembership?.role === "owner";

  const inboxCount = useMemo(() => stops.filter((s) => s.dayId === null).length, [stops]);
  const visitedCount = useMemo(() => stops.filter((s) => s.visited).length, [stops]);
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

  const weatherLat = activeTrip?.trip.centerLat ?? stops.find((s) => s.lat !== null)?.lat ?? null;
  const weatherLng = activeTrip?.trip.centerLng ?? stops.find((s) => s.lng !== null)?.lng ?? null;
  const weatherStart = activeTrip?.trip.startDate ?? days[0]?.date ?? null;
  const weatherEnd = activeTrip?.trip.endDate ?? weatherStart;

  const weatherQuery = useQuery({
    queryKey: ["geo", "weather", weatherLat, weatherLng, weatherStart, weatherEnd],
    enabled: Boolean(weatherStart && weatherEnd && weatherLat !== null && weatherLng !== null),
    retry: false,
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/geo/weather", {
        params: {
          query: {
            lat: weatherLat!,
            lng: weatherLng!,
            startDate: weatherStart!,
            endDate: weatherEnd!,
          },
        },
      });
      if (error || !data) return [] as WeatherDay[];
      return (data.days ?? []) as WeatherDay[];
    },
  });

  const stopsByDayId = useMemo(() => {
    const map = new Map<string, Stop[]>();
    for (const s of stops) {
      if (!s.dayId) continue;
      const list = map.get(s.dayId) ?? [];
      list.push(s);
      map.set(s.dayId, list);
    }
    for (const [key, list] of map.entries()) {
      map.set(
        key,
        [...list].sort((a, b) => a.position - b.position),
      );
    }
    return map;
  }, [stops]);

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

  async function handleDuplicateTrip() {
    const { data, error } = await api.POST("/api/v1/trips/{tripId}/duplicate", {
      params: { path: { tripId } },
      body: {},
    });
    if (error || !data) {
      pushToast(extractApiError(error, "Failed to duplicate trip"), "error");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["trips"] });
    pushToast(`Duplicated "${data.trip.title}"`, "success");
    onNavigate(`/trips/${data.trip.id}`);
  }

  async function handleToggleArchive() {
    if (!activeTrip || !canEdit) return;
    const nextArchived = !activeTrip.trip.archivedAt;
    const { error } = await api.PATCH("/api/v1/trips/{tripId}", {
      params: { path: { tripId } },
      body: { archived: nextArchived },
    });
    if (error) {
      pushToast(extractApiError(error, "Failed to update trip"), "error");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["trips"] });
    await queryClient.invalidateQueries({ queryKey: ["trip", tripId, "detail"] });
    pushToast(nextArchived ? "Trip archived" : "Trip restored", "success");
  }

  function openMap(dayFilter?: string | null | "all") {
    if (dayFilter === undefined || dayFilter === "all") {
      onNavigate(`/trips/${tripId}/map`);
    } else if (dayFilter === null) {
      onNavigate(`/trips/${tripId}/map?day=inbox`);
    } else {
      onNavigate(`/trips/${tripId}/map?day=${encodeURIComponent(dayFilter)}`);
    }
  }

  if (tripDetailQuery.isLoading) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-[var(--bg-canvas)] p-6">
        <div className="glass-surface flex items-center gap-3 px-5 py-3.5 text-sm font-medium">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--travel-accent)]" />
          <span>Loading trip...</span>
        </div>
      </div>
    );
  }

  if (tripDetailQuery.isError || !activeTrip) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-[var(--bg-canvas)] p-6">
        <div className="w-full max-w-md">
          <EmptyState
            icon={<Compass className="h-6 w-6" />}
            title="Trip unavailable"
            description="Could not load this trip or you no longer have access."
            action={
              <GlassButton variant="primary" onClick={() => onNavigate("/", true)}>
                <ArrowLeft className="h-4 w-4" />
                Back Home
              </GlassButton>
            }
          />
        </div>
      </div>
    );
  }

  const trip = activeTrip.trip;
  const heroPhoto = coverUrlForTrip(trip.title, trip.destination, trip.coverImageUrl);
  const tabs: Array<{ id: DetailTab; label: string }> = [
    { id: "overview", label: "Overview" },
    { id: "itinerary", label: "Itinerary" },
    { id: "wallet", label: "Wallet" },
    { id: "budget", label: "Budget" },
    { id: "lists", label: "Lists" },
  ];

  return (
    <div className="min-h-screen w-full bg-[var(--bg-canvas)]">
      {/* Editorial Photo Hero with Restrained Liquid Glass Chrome */}
      <header className="relative h-[300px] w-full overflow-hidden sm:h-[340px]">
        <img src={heroPhoto} alt={trip.title} className="h-full w-full object-cover" />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-slate-950/60 via-slate-950/25 to-slate-950/85"
        />

        <div className="relative z-10 mx-auto flex h-full max-w-5xl flex-col justify-between px-4 pt-5 pb-10 sm:px-6 sm:pb-12">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onNavigate("/")}
              aria-label="Back to Home"
              className="liquid-chrome-hero flex h-10 w-10 items-center justify-center"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {canEdit ? (
                <button
                  type="button"
                  onClick={() => setIngestOpen(true)}
                  className="liquid-chrome-hero flex items-center gap-1.5 px-3 py-2 text-xs font-semibold"
                >
                  <Sparkles className="h-3.5 w-3.5 text-sky-300" />
                  <span className="hidden sm:inline">Paste Anything</span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => setShareOpen(true)}
                aria-label="Share trip"
                className="liquid-chrome-hero flex h-10 w-10 items-center justify-center sm:w-auto sm:gap-1.5 sm:px-3"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span className="hidden text-xs font-semibold sm:inline">Share</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  void handleDuplicateTrip();
                }}
                aria-label="Duplicate trip"
                title="Duplicate trip"
                className="liquid-chrome-hero flex h-10 w-10 items-center justify-center"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>

              <a
                href={exportTripUrl(tripId, "ics")}
                download
                aria-label="Export calendar (.ics)"
                title="Export .ics"
                className="liquid-chrome-hero flex h-10 w-10 items-center justify-center"
              >
                <Download className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-white/85">
                {trip.destination ? (
                  <span className="inline-flex items-center gap-1 font-medium">
                    <MapPin className="h-3.5 w-3.5 text-sky-300" />
                    {trip.destination}
                  </span>
                ) : null}
                {trip.startDate ? (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-white/75" />
                    {formatDateShort(trip.startDate)}
                    {trip.endDate ? ` - ${formatDateShort(trip.endDate)}` : ""}
                  </span>
                ) : null}
              </div>
              <h1 className="editorial-serif mt-1 truncate text-3xl leading-tight font-medium text-white sm:text-4xl">
                {trip.title}
              </h1>
            </div>

            <button
              type="button"
              onClick={() => openMap(activeDayId)}
              className="liquid-chrome-hero flex shrink-0 items-center gap-2 px-4 py-2.5 text-xs font-semibold shadow-lg transition hover:scale-[1.02]"
            >
              <MapIcon className="h-4 w-4 text-sky-300" />
              <span>Open Map</span>
            </button>
          </div>
        </div>
      </header>

      {/* Crisp Solid Editorial Content Sheet */}
      <main className="relative z-20 -mt-6 rounded-t-[28px] bg-[var(--bg-canvas)] px-4 pt-5 pb-20 sm:px-6">
        <div className="mx-auto max-w-5xl space-y-6">
          {/* Collaborator & Sync Metadata Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex -space-x-2">
                {activeTrip.members.slice(0, 4).map((member) => (
                  <div
                    key={member.id}
                    title={`${member.name} (${member.role})`}
                    className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[var(--bg-canvas)] bg-[var(--ink-primary)] text-[11px] font-bold text-[var(--ink-fg)]"
                  >
                    {getInitials(member.name)}
                  </div>
                ))}
              </div>
              <span className="text-xs text-[var(--glass-text-muted)]">
                {activeTrip.members.length}{" "}
                {activeTrip.members.length === 1 ? "traveler" : "travelers"}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  wsConnected
                    ? "bg-emerald-500/12 text-[var(--glass-success)]"
                    : "bg-amber-500/12 text-[var(--glass-warning)]"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    wsConnected ? "bg-emerald-500" : "bg-amber-500"
                  }`}
                />
                {wsConnected
                  ? presence.length > 1
                    ? `${presence.length} live`
                    : "Synced"
                  : "Offline / Polling"}
              </span>
            </div>

            {canEdit ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void handleToggleArchive();
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-1.5 text-xs font-medium text-[var(--glass-text-muted)] transition hover:text-[var(--glass-text)]"
                >
                  {trip.archivedAt ? (
                    <>
                      <ArchiveRestore className="h-3.5 w-3.5" />
                      Restore
                    </>
                  ) : (
                    <>
                      <Archive className="h-3.5 w-3.5" />
                      Archive
                    </>
                  )}
                </button>
              </div>
            ) : null}
          </div>

          {/* Clean Editorial Underline Tab Bar */}
          <div className="border-b border-[var(--card-border)]">
            <nav
              aria-label="Trip sections"
              className="-mb-px flex items-center gap-6 overflow-x-auto"
            >
              {tabs.map((tab) => {
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`shrink-0 border-b-2 pb-3 text-sm transition ${
                      selected
                        ? "border-[var(--ink-primary)] font-semibold text-[var(--glass-text)]"
                        : "border-transparent font-medium text-[var(--glass-text-muted)] hover:text-[var(--glass-text)]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Overview Tab */}
          {activeTab === "overview" ? (
            <div className="space-y-7">
              {/* Inside This Trip Pill Strip */}
              <div className="space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--glass-text-muted)]">
                  Inside this trip
                </p>
                <div className="glass-surface grid grid-cols-2 gap-2 p-2 sm:grid-cols-4">
                  <button
                    type="button"
                    onClick={() => openMap("all")}
                    className="flex flex-col items-center gap-1.5 rounded-2xl px-3 py-3 text-center transition hover:bg-[var(--card-bg-subtle)]"
                  >
                    <MapIcon className="h-4 w-4 text-[var(--travel-accent)]" />
                    <span className="text-xs font-semibold">Detail Map</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("itinerary")}
                    className="flex flex-col items-center gap-1.5 rounded-2xl px-3 py-3 text-center transition hover:bg-[var(--card-bg-subtle)]"
                  >
                    <RouteIcon className="h-4 w-4 text-emerald-500" />
                    <span className="text-xs font-semibold">Day Plan ({stops.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("wallet")}
                    className="flex flex-col items-center gap-1.5 rounded-2xl px-3 py-3 text-center transition hover:bg-[var(--card-bg-subtle)]"
                  >
                    <Ticket className="h-4 w-4 text-violet-500" />
                    <span className="text-xs font-semibold">Wallet ({bookings.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("budget")}
                    className="flex flex-col items-center gap-1.5 rounded-2xl px-3 py-3 text-center transition hover:bg-[var(--card-bg-subtle)]"
                  >
                    <Wallet className="h-4 w-4 text-amber-500" />
                    <span className="text-xs font-semibold">
                      {trip.budgetCents ? formatMoney(trip.budgetCents, trip.currency) : "Budget"}
                    </span>
                  </button>
                </div>
              </div>

              {/* About & Summary */}
              <div className="grid gap-4 md:grid-cols-3">
                <div className="glass-card p-5 md:col-span-2">
                  <h2 className="text-sm font-semibold">About this trip</h2>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--glass-text-muted)]">
                    {trip.subtitle ||
                      `Plan your stops day-by-day across ${trip.destination || trip.title}, save bookings with encrypted confirmation codes, and split shared costs cleanly.`}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <GlassBadge tone="accent">{days.length} days</GlassBadge>
                    <GlassBadge>{stops.length} stops</GlassBadge>
                    {visitedCount > 0 ? (
                      <GlassBadge tone="success">
                        <Check className="h-3 w-3" />
                        {visitedCount} visited
                      </GlassBadge>
                    ) : null}
                    {inboxCount > 0 ? <GlassBadge>{inboxCount} in inbox</GlassBadge> : null}
                  </div>
                </div>

                <div className="glass-card p-5">
                  <h2 className="text-sm font-semibold">Collaborators & Exports</h2>
                  <p className="mt-1.5 text-xs text-[var(--glass-text-muted)]">
                    Invite friends or download offline files anytime.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <GlassButton size="sm" onClick={() => setShareOpen(true)}>
                      <Users className="h-3.5 w-3.5" />
                      Manage
                    </GlassButton>
                    <a
                      href={exportTripUrl(tripId, "gpx")}
                      download
                      className="glass-button px-3 py-1.5 text-xs"
                    >
                      GPX
                    </a>
                    <a
                      href={exportTripUrl(tripId, "json")}
                      download
                      className="glass-button px-3 py-1.5 text-xs"
                    >
                      JSON
                    </a>
                  </div>
                </div>
              </div>

              {/* Open-Meteo Weather Forecast Strip */}
              {weatherQuery.data && weatherQuery.data.length > 0 ? (
                <section className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <CloudSun className="h-4 w-4 text-[var(--travel-accent)]" />
                    <h2 className="text-sm font-semibold">Forecast</h2>
                  </div>
                  <div className="flex gap-2.5 overflow-x-auto pb-1">
                    {weatherQuery.data.slice(0, 7).map((w) => (
                      <div
                        key={w.date}
                        className="glass-card flex min-w-[105px] shrink-0 flex-col gap-1 px-3.5 py-2.5"
                      >
                        <span className="text-[11px] font-semibold text-[var(--glass-text-muted)]">
                          {formatDateShort(w.date)}
                        </span>
                        <span className="text-sm font-bold">
                          {w.tempMinC != null ? Math.round(w.tempMinC) : "-"}° /{" "}
                          {w.tempMaxC != null ? Math.round(w.tempMaxC) : "-"}°
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {/* Day-by-Day Preview Cards */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="editorial-serif text-xl font-medium">Itinerary by day</h2>
                  {canEdit ? (
                    <GlassButton size="sm" onClick={() => void handleAddDay()}>
                      <Plus className="h-3.5 w-3.5" />
                      Add Day
                    </GlassButton>
                  ) : null}
                </div>

                {days.length === 0 ? (
                  <EmptyState
                    icon={<Calendar className="h-5 w-5" />}
                    title="No days planned yet"
                    description="Add your first day or drop ideas directly into the Unscheduled Inbox."
                    action={
                      canEdit ? (
                        <GlassButton variant="primary" onClick={() => void handleAddDay()}>
                          <Plus className="h-4 w-4" />
                          Add Day 1
                        </GlassButton>
                      ) : null
                    }
                  />
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {days.map((day) => {
                      const dayStops = stopsByDayId.get(day.id) ?? [];
                      const color = getDayColor(day);
                      return (
                        <div key={day.id} className="glass-card glass-card-interactive p-4">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveDayId(day.id);
                                setActiveTab("itinerary");
                              }}
                              className="min-w-0 flex-1 text-left"
                            >
                              <div className="flex items-center gap-2">
                                <span
                                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: color }}
                                />
                                <span className="text-sm font-semibold">
                                  Day {day.dayIndex + 1}
                                  {day.title && day.title !== `Day ${day.dayIndex + 1}`
                                    ? ` - ${day.title}`
                                    : ""}
                                </span>
                              </div>
                              <p className="mt-0.5 text-xs text-[var(--glass-text-muted)]">
                                {day.date ? `${formatDateShort(day.date)} - ` : ""}
                                {dayStops.length} {dayStops.length === 1 ? "stop" : "stops"}
                              </p>
                            </button>

                            <GlassButton
                              size="sm"
                              onClick={() => openMap(day.id)}
                              title="Open day on map"
                            >
                              <MapIcon className="h-3.5 w-3.5" />
                              Map
                            </GlassButton>
                          </div>

                          {dayStops.length > 0 ? (
                            <div className="mt-3 space-y-1.5 border-t border-[var(--card-border)] pt-2.5">
                              {dayStops.slice(0, 3).map((s, idx) => (
                                <button
                                  key={s.id}
                                  type="button"
                                  onClick={() => {
                                    setActiveDayId(day.id);
                                    setSelectedStopId(s.id);
                                    setActiveTab("itinerary");
                                  }}
                                  className="flex w-full items-center gap-2 text-left text-xs text-[var(--glass-text-muted)] hover:text-[var(--glass-text)]"
                                >
                                  <span
                                    className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-slate-950"
                                    style={{ backgroundColor: color }}
                                  >
                                    {idx + 1}
                                  </span>
                                  <span className="truncate font-medium text-[var(--glass-text)]">
                                    {s.name}
                                  </span>
                                  {s.startTime ? (
                                    <span className="ml-auto shrink-0 text-[11px]">
                                      {s.startTime}
                                    </span>
                                  ) : null}
                                </button>
                              ))}
                              {dayStops.length > 3 ? (
                                <p className="text-[11px] font-medium text-[var(--travel-accent)]">
                                  +{dayStops.length - 3} more stops
                                </p>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          ) : null}

          {/* Itinerary Tab */}
          {activeTab === "itinerary" ? (
            <div className="space-y-4">
              {/* Inline Day Selector Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  <button
                    type="button"
                    onClick={() => setActiveDayId("all")}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                      activeDayId === "all"
                        ? "bg-[var(--ink-primary)] text-[var(--ink-fg)]"
                        : "border border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--glass-text-muted)]"
                    }`}
                  >
                    All ({stops.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveDayId(null)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                      activeDayId === null
                        ? "bg-[var(--ink-primary)] text-[var(--ink-fg)]"
                        : "border border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--glass-text-muted)]"
                    }`}
                  >
                    <Inbox className="h-3.5 w-3.5" />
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
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                          selected
                            ? "bg-[var(--ink-primary)] text-[var(--ink-fg)]"
                            : "border border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--glass-text-muted)]"
                        }`}
                      >
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
                        <span>Day {day.dayIndex + 1}</span>
                      </button>
                    );
                  })}
                  {canEdit ? (
                    <GlassButton size="sm" onClick={() => void handleAddDay()}>
                      <Plus className="h-3.5 w-3.5" />
                      Day
                    </GlassButton>
                  ) : null}
                </div>

                <div className="flex items-center gap-2">
                  {routeQuery.data ? (
                    <GlassBadge tone="accent">
                      {formatDistance(routeQuery.data.distanceMeters)} -{" "}
                      {formatDuration(routeQuery.data.durationSeconds)}
                    </GlassBadge>
                  ) : null}
                  <GlassButton size="sm" onClick={() => openMap(activeDayId)}>
                    <MapIcon className="h-3.5 w-3.5" />
                    Map View
                  </GlassButton>
                </div>
              </div>

              <div className="grid gap-5 lg:grid-cols-12">
                <div className={selectedStop ? "lg:col-span-7" : "lg:col-span-12"}>
                  <ItineraryTab
                    trip={activeTrip}
                    days={days}
                    stops={stops}
                    activeDayId={activeDayId}
                    selectedStopId={selectedStopId}
                    route={routeQuery.data ?? null}
                    canEdit={canEdit}
                    onSelectDay={(id) => setActiveDayId(id)}
                    onSelectStop={(id) => setSelectedStopId(id)}
                  />
                </div>

                {selectedStop ? (
                  <div className="lg:col-span-5">
                    <StopInspector
                      tripId={tripId}
                      stop={selectedStop}
                      days={days}
                      currency={trip.currency}
                      canEdit={canEdit}
                      onClose={() => setSelectedStopId(null)}
                      onDeleted={() => setSelectedStopId(null)}
                    />
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {activeTab === "wallet" ? (
            <WalletTab
              tripId={tripId}
              currency={trip.currency}
              days={days}
              stops={stops}
              canEdit={canEdit}
              onSelectStop={(stopId) => {
                setSelectedStopId(stopId);
                setActiveTab("itinerary");
              }}
            />
          ) : null}

          {activeTab === "budget" ? (
            <BudgetTab
              trip={activeTrip}
              members={activeTrip.members}
              stops={stops}
              bookings={bookings}
              canEdit={canEdit}
            />
          ) : null}

          {activeTab === "lists" ? (
            <ListsTab tripId={tripId} members={activeTrip.members} canEdit={canEdit} />
          ) : null}
        </div>
      </main>

      <SmartIngestModal
        open={ingestOpen}
        tripId={tripId}
        days={days}
        defaultDayId={activeDayId === "all" ? null : activeDayId}
        aiEnabled={meta?.features.aiIngestEnabled ?? false}
        onClose={() => setIngestOpen(false)}
      />

      <ShareCollaboratorsModal
        open={shareOpen}
        trip={activeTrip}
        isOwner={isOwner}
        canEdit={canEdit}
        currentUserId={user?.id ?? ""}
        onClose={() => setShareOpen(false)}
        onLeftTrip={() => {
          setShareOpen(false);
          void queryClient.invalidateQueries({ queryKey: ["trips"] });
          onNavigate("/", true);
        }}
      />
    </div>
  );
}
