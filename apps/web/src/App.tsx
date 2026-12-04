import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronUp,
  Compass,
  ListChecks,
  MapPin,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Route as RouteIcon,
  Ticket,
  Wallet,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AccountAdminModal } from "./components/auth/AccountAdminModal";
import { AuthScreen, InviteAcceptView } from "./components/auth/AuthScreen";
import { BudgetTab } from "./components/budget/BudgetTab";
import { GlassButton, GlassPanel } from "./components/glass/primitives";
import { useToast } from "./components/glass/Toast";
import { SmartIngestModal } from "./components/ingest/SmartIngestModal";
import { ItineraryTab } from "./components/itinerary/ItineraryTab";
import { StopInspector } from "./components/itinerary/StopInspector";
import { ListsTab } from "./components/lists/ListsTab";
import { TripMap } from "./components/map/TripMap";
import { TopBar } from "./components/shell/TopBar";
import { CreateTripModal } from "./components/trips/CreateTripModal";
import { PublicTripView } from "./components/trips/PublicTripView";
import { ShareCollaboratorsModal } from "./components/trips/ShareCollaboratorsModal";
import { WalletTab } from "./components/wallet/WalletTab";
import { api, extractApiError } from "./lib/api";
import { useAuth } from "./lib/auth";
import { useTripRealtime } from "./lib/realtime";
import { useRoute } from "./lib/router";
import type {
  Booking,
  Day,
  GeoRoute,
  Stop,
  TripDetail,
  TripListItem,
  WeatherDay,
} from "./lib/types";

type DockTab = "itinerary" | "wallet" | "budget" | "lists";

function TripWorkspace({
  routeTripId,
  onNavigate,
}: {
  routeTripId: string | null;
  onNavigate: (path: string, replace?: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const { user, meta } = useAuth();
  const { pushToast } = useToast();

  const [activeTab, setActiveTab] = useState<DockTab>("itinerary");
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activeDayId, setActiveDayId] = useState<string | null | "all">("all");
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);

  const [createTripOpen, setCreateTripOpen] = useState(false);
  const [ingestOpen, setIngestOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  const tripsQuery = useQuery({
    queryKey: ["trips"],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/trips");
      if (error || !data) throw new Error(extractApiError(error, "Failed to load trips"));
      return data.trips as TripListItem[];
    },
  });

  const trips = tripsQuery.data ?? [];

  const activeTripId = useMemo(() => {
    if (routeTripId && trips.some((t) => t.id === routeTripId)) {
      return routeTripId;
    }
    if (routeTripId && tripsQuery.isLoading) {
      return routeTripId;
    }
    const firstActive = trips.find((t) => t.archivedAt === null);
    return firstActive?.id ?? trips[0]?.id ?? null;
  }, [routeTripId, trips, tripsQuery.isLoading]);

  useEffect(() => {
    if (!tripsQuery.isLoading && activeTripId && routeTripId !== activeTripId) {
      onNavigate(`/trips/${activeTripId}`, true);
    }
  }, [activeTripId, routeTripId, tripsQuery.isLoading, onNavigate]);

  const tripDetailQuery = useQuery({
    queryKey: ["trip", activeTripId, "detail"],
    enabled: Boolean(activeTripId),
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/trips/{tripId}", {
        params: { path: { tripId: activeTripId! } },
      });
      if (error || !data) throw new Error(extractApiError(error, "Failed to load trip"));
      return data as TripDetail;
    },
  });

  const daysQuery = useQuery({
    queryKey: ["trip", activeTripId, "days"],
    enabled: Boolean(activeTripId),
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/trips/{tripId}/days", {
        params: { path: { tripId: activeTripId! } },
      });
      if (error || !data) throw new Error(extractApiError(error, "Failed to load days"));
      return data.days as Day[];
    },
  });

  const stopsQuery = useQuery({
    queryKey: ["trip", activeTripId, "stops"],
    enabled: Boolean(activeTripId),
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/trips/{tripId}/stops", {
        params: { path: { tripId: activeTripId! } },
      });
      if (error || !data) throw new Error(extractApiError(error, "Failed to load stops"));
      return data.stops as Stop[];
    },
  });

  const bookingsQuery = useQuery({
    queryKey: ["trip", activeTripId, "bookings"],
    enabled: Boolean(activeTripId),
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/trips/{tripId}/bookings", {
        params: { path: { tripId: activeTripId! } },
      });
      if (error || !data) throw new Error(extractApiError(error, "Failed to load bookings"));
      return data.bookings as Booking[];
    },
  });

  const activeTrip = tripDetailQuery.data ?? null;
  const days = daysQuery.data ?? [];
  const stops = stopsQuery.data ?? [];
  const bookings = bookingsQuery.data ?? [];

  // Keep activeDayId valid when switching trips or deleting days.
  useEffect(() => {
    setSelectedStopId(null);
    if (days.length > 0) {
      setActiveDayId((prev) => {
        if (prev === null || prev === "all") return prev;
        return days.some((d) => d.id === prev) ? prev : days[0]!.id;
      });
    } else {
      setActiveDayId("all");
    }
  }, [activeTripId, days]);

  const { connected: wsConnected, presence } = useTripRealtime(
    activeTripId,
    Boolean(activeTripId && user),
  );

  const myMembership = useMemo(() => {
    if (!activeTrip || !user) return null;
    return activeTrip.members.find((m) => m.userId === user.id) ?? null;
  }, [activeTrip, user]);

  const canEdit = myMembership?.role === "owner" || myMembership?.role === "editor";
  const isOwner = myMembership?.role === "owner";

  const inboxCount = useMemo(() => stops.filter((s) => s.dayId === null).length, [stops]);

  const selectedStop = useMemo(
    () => stops.find((s) => s.id === selectedStopId) ?? null,
    [stops, selectedStopId],
  );

  const activeDayObj = useMemo(
    () =>
      activeDayId && activeDayId !== "all"
        ? (days.find((d) => d.id === activeDayId) ?? null)
        : null,
    [days, activeDayId],
  );

  const activeDayGeoStops = useMemo(() => {
    if (!activeDayId || activeDayId === "all") return [];
    return stops
      .filter((s) => s.dayId === activeDayId && s.lat !== null && s.lng !== null)
      .sort((a, b) => a.position - b.position);
  }, [stops, activeDayId]);

  const routeMode = useMemo<"walk" | "drive" | "bike">(() => {
    const firstMode = activeDayGeoStops[0]?.transportModeToNext;
    if (firstMode === "drive" || firstMode === "bike") return firstMode;
    return "walk";
  }, [activeDayGeoStops]);

  const routeQuery = useQuery({
    queryKey: [
      "trip",
      activeTripId,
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

  const weatherDate = activeDayObj?.date ?? activeTrip?.trip.startDate ?? null;
  const weatherLat = activeTrip?.trip.centerLat ?? stops.find((s) => s.lat !== null)?.lat ?? null;
  const weatherLng = activeTrip?.trip.centerLng ?? stops.find((s) => s.lng !== null)?.lng ?? null;

  const weatherQuery = useQuery({
    queryKey: ["geo", "weather", weatherLat, weatherLng, weatherDate],
    enabled: Boolean(weatherDate && weatherLat !== null && weatherLng !== null),
    retry: false,
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/geo/weather", {
        params: {
          query: {
            lat: weatherLat!,
            lng: weatherLng!,
            startDate: weatherDate!,
            endDate: weatherDate!,
          },
        },
      });
      if (error || !data) return null;
      return (data.days[0] as WeatherDay | undefined) ?? null;
    },
  });

  async function handleAddDay() {
    if (!activeTripId || !canEdit) return;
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
      params: { path: { tripId: activeTripId } },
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
    await queryClient.invalidateQueries({ queryKey: ["trip", activeTripId, "days"] });
    await queryClient.invalidateQueries({ queryKey: ["trips"] });
    setActiveDayId(data.day.id);
    pushToast(`Added ${data.day.title || `Day ${nextIndex + 1}`}`, "success");
  }

  async function handleDuplicateTrip() {
    if (!activeTripId) return;
    const { data, error } = await api.POST("/api/v1/trips/{tripId}/duplicate", {
      params: { path: { tripId: activeTripId } },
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

  async function handleToggleArchiveTrip() {
    if (!activeTrip || !canEdit) return;
    const nextArchived = !activeTrip.trip.archivedAt;
    const { error } = await api.PATCH("/api/v1/trips/{tripId}", {
      params: { path: { tripId: activeTrip.trip.id } },
      body: { archived: nextArchived },
    });
    if (error) {
      pushToast(extractApiError(error, "Failed to update trip"), "error");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["trips"] });
    await queryClient.invalidateQueries({ queryKey: ["trip", activeTrip.trip.id, "detail"] });
    pushToast(nextArchived ? "Trip archived" : "Trip restored", "success");
  }

  async function handleDropPin(coords: { lat: number; lng: number }) {
    if (!activeTripId || !canEdit) return;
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
        if (data.place.category) {
          category = data.place.category as Stop["category"];
        }
      }
    } catch {
      // Fallback to coordinate label if reverse lookup fails.
    }

    const targetDayId = activeDayId === "all" ? null : activeDayId;
    const { data, error } = await api.POST("/api/v1/trips/{tripId}/stops", {
      params: { path: { tripId: activeTripId } },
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
    await queryClient.invalidateQueries({ queryKey: ["trip", activeTripId, "stops"] });
    await queryClient.invalidateQueries({ queryKey: ["trips"] });
    setSelectedStopId(data.stop.id);
    setActiveTab("itinerary");
    setDockCollapsed(false);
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

  const tabItems: Array<{ id: DockTab; label: string; icon: typeof RouteIcon }> = [
    { id: "itinerary", label: "Itinerary", icon: RouteIcon },
    { id: "wallet", label: "Wallet", icon: Ticket },
    { id: "budget", label: "Budget", icon: Wallet },
    { id: "lists", label: "Lists", icon: ListChecks },
  ];

  return (
    <div className="relative h-screen w-screen overflow-hidden">
      {/* Permanent Full-Bleed Map Canvas */}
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
          onSelectStop={(id) => {
            setSelectedStopId(id);
          }}
          onDropPin={handleDropPin}
        />
      </div>

      {/* Floating Top Bar */}
      <TopBar
        trips={trips}
        activeTrip={activeTrip}
        days={days}
        inboxCount={inboxCount}
        activeDayId={activeDayId}
        weather={weatherQuery.data ?? null}
        presence={presence}
        wsConnected={wsConnected}
        canEdit={canEdit}
        isOwner={isOwner}
        onSelectTrip={(id) => onNavigate(`/trips/${id}`)}
        onSelectDay={(dayId) => setActiveDayId(dayId)}
        onAddDay={() => {
          void handleAddDay();
        }}
        onOpenCreateTrip={() => setCreateTripOpen(true)}
        onOpenIngest={() => setIngestOpen(true)}
        onOpenShare={() => setShareOpen(true)}
        onOpenAccount={() => setAccountOpen(true)}
        onDuplicateTrip={() => {
          void handleDuplicateTrip();
        }}
        onToggleArchiveTrip={() => {
          void handleToggleArchiveTrip();
        }}
      />

      {/* Empty State Welcome Card for Brand-New Users */}
      {!tripsQuery.isLoading && trips.length === 0 ? (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center p-4">
          <GlassPanel className="pointer-events-auto max-w-md p-7 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-3xl border border-white/25 bg-sky-400/20 text-sky-300">
              <Compass className="h-7 w-7" />
            </div>
            <h1 className="text-xl font-semibold tracking-tight">Plan your first trip</h1>
            <p className="mt-2 text-sm text-[var(--glass-text-muted)]">
              Build a day-by-day map itinerary, drop pins anywhere, store encrypted bookings, and
              split costs with travel companions.
            </p>
            <div className="mt-5 flex justify-center gap-2.5">
              <GlassButton variant="primary" size="lg" onClick={() => setCreateTripOpen(true)}>
                <Plus className="h-4 w-4" />
                Create First Trip
              </GlassButton>
            </div>
          </GlassPanel>
        </div>
      ) : null}

      {/* Floating Left Liquid Glass Dock (Bottom Sheet on Mobile) */}
      {activeTrip ? (
        dockCollapsed ? (
          <div className="fixed bottom-4 left-4 z-20 md:top-[78px] md:bottom-auto">
            <GlassButton
              size="md"
              onClick={() => setDockCollapsed(false)}
              className="glass-pill px-4 py-2.5 shadow-xl"
              aria-label="Open trip workspace"
            >
              <PanelLeftOpen className="h-4 w-4 text-sky-400" />
              <span className="text-xs font-semibold">{activeTrip.trip.title}</span>
              <ChevronUp className="h-3.5 w-3.5 md:hidden" />
            </GlassButton>
          </div>
        ) : (
          <aside className="fixed right-3 bottom-3 left-3 z-20 flex max-h-[60vh] flex-col md:top-[78px] md:right-auto md:bottom-3 md:left-3 md:max-h-none md:w-[410px]">
            <GlassPanel className="flex h-full flex-col overflow-hidden">
              {/* Dock Header + 4-Tab Segmented Switch */}
              <div className="flex items-center justify-between gap-2 border-b border-white/12 px-3.5 py-2.5">
                <div className="glass-segment flex-1 justify-between">
                  {tabItems.map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`flex flex-1 items-center justify-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium transition ${
                          active
                            ? "bg-[var(--glass-bg-active)] text-[var(--glass-text)] shadow-sm"
                            : "text-[var(--glass-text-muted)] hover:text-[var(--glass-text)]"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
                <GlassButton
                  size="sm"
                  variant="ghost"
                  onClick={() => setDockCollapsed(true)}
                  aria-label="Collapse workspace panel"
                  title="Collapse panel"
                  className="h-8 w-8 shrink-0 rounded-full p-0"
                >
                  <PanelLeftClose className="hidden h-4 w-4 md:block" />
                  <ChevronDown className="h-4 w-4 md:hidden" />
                </GlassButton>
              </div>

              {/* Active Tab Content */}
              <div className="glass-scroll flex-1 overflow-y-auto p-3.5">
                {activeTab === "itinerary" ? (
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
                ) : activeTab === "wallet" ? (
                  <WalletTab
                    tripId={activeTrip.trip.id}
                    currency={activeTrip.trip.currency}
                    days={days}
                    stops={stops}
                    canEdit={canEdit}
                    onSelectStop={(stopId) => {
                      setSelectedStopId(stopId);
                      setActiveTab("itinerary");
                    }}
                  />
                ) : activeTab === "budget" ? (
                  <BudgetTab
                    trip={activeTrip}
                    members={activeTrip.members}
                    stops={stops}
                    bookings={bookings}
                    canEdit={canEdit}
                  />
                ) : (
                  <ListsTab
                    tripId={activeTrip.trip.id}
                    members={activeTrip.members}
                    canEdit={canEdit}
                  />
                )}
              </div>
            </GlassPanel>
          </aside>
        )
      ) : null}

      {/* Contextual Right Floating Stop Inspector */}
      {activeTrip && selectedStop ? (
        <aside className="fixed right-3 bottom-3 left-3 z-30 max-h-[75vh] md:top-[78px] md:bottom-3 md:left-auto md:max-h-none md:w-[360px]">
          <StopInspector
            tripId={activeTrip.trip.id}
            stop={selectedStop}
            days={days}
            currency={activeTrip.trip.currency}
            canEdit={canEdit}
            onClose={() => setSelectedStopId(null)}
            onDeleted={() => setSelectedStopId(null)}
          />
        </aside>
      ) : null}

      {/* Modals */}
      <CreateTripModal
        open={createTripOpen}
        onClose={() => setCreateTripOpen(false)}
        onCreated={(trip) => {
          setCreateTripOpen(false);
          onNavigate(`/trips/${trip.id}`);
        }}
      />

      {activeTrip ? (
        <>
          <SmartIngestModal
            open={ingestOpen}
            tripId={activeTrip.trip.id}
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
        </>
      ) : null}

      <AccountAdminModal open={accountOpen} onClose={() => setAccountOpen(false)} />
    </div>
  );
}

export function App() {
  const { user, isLoading } = useAuth();
  const { route, navigate } = useRoute();

  if (route.kind === "share") {
    return <PublicTripView shareToken={route.shareToken} onNavigateHome={() => navigate("/")} />;
  }

  if (isLoading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[var(--canvas-bg)]">
        <div className="glass-pill flex items-center gap-2.5 px-5 py-3 text-sm font-medium">
          <MapPin className="h-4 w-4 animate-pulse text-sky-400" />
          <span>Loading Meridian...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen inviteToken={route.kind === "invite" ? route.token : undefined} />;
  }

  if (route.kind === "invite") {
    return (
      <InviteAcceptView
        token={route.token}
        onAccepted={(tripId) => navigate(`/trips/${tripId}`, true)}
        onCancel={() => navigate("/", true)}
      />
    );
  }

  return (
    <TripWorkspace
      routeTripId={route.kind === "trip" ? route.tripId : null}
      onNavigate={navigate}
    />
  );
}
