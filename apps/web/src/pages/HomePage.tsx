import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  Calendar,
  Compass,
  Globe2,
  MapPin,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";
import { type FormEvent, useMemo, useState } from "react";
import { GlassBadge, GlassButton, GlassPanel, GlassSelect } from "../components/glass/primitives";
import { useToast } from "../components/glass/Toast";
import { SmartIngestModal } from "../components/ingest/SmartIngestModal";
import { CreateTripModal } from "../components/trips/CreateTripModal";
import { api, extractApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { coverUrlForTrip, HOME_HERO_IMAGE_URL } from "../lib/covers";
import { type Day, formatDateShort, formatMoney, type TripListItem } from "../lib/types";

export interface HomePageProps {
  onNavigate: (path: string) => void;
}

export function HomePage({ onNavigate }: HomePageProps) {
  const queryClient = useQueryClient();
  const { user, meta } = useAuth();
  const { pushToast } = useToast();

  const [heroSearch, setHeroSearch] = useState("");
  const [createTripOpen, setCreateTripOpen] = useState(false);
  const [ingestOpen, setIngestOpen] = useState(false);
  const [ingestTripId, setIngestTripId] = useState<string>("");
  const [showArchived, setShowArchived] = useState(false);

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

  const trips = tripsQuery.data ?? [];

  const activeTrips = useMemo(() => trips.filter((t) => t.archivedAt === null), [trips]);
  const archivedTrips = useMemo(() => trips.filter((t) => t.archivedAt !== null), [trips]);
  const editableActiveTrips = useMemo(
    () => activeTrips.filter((t) => t.role === "owner" || t.role === "editor"),
    [activeTrips],
  );

  const resolvedIngestTripId = useMemo(() => {
    if (ingestTripId && editableActiveTrips.some((t) => t.id === ingestTripId)) {
      return ingestTripId;
    }
    return editableActiveTrips[0]?.id ?? "";
  }, [ingestTripId, editableActiveTrips]);

  const ingestDaysQuery = useQuery({
    queryKey: ["trip", resolvedIngestTripId, "days"],
    enabled: ingestOpen && Boolean(resolvedIngestTripId),
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/trips/{tripId}/days", {
        params: { path: { tripId: resolvedIngestTripId } },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to load trip days"));
      }
      return data.days as Day[];
    },
  });

  const unarchiveMutation = useMutation({
    mutationFn: async (tripId: string) => {
      const { error } = await api.PATCH("/api/v1/trips/{tripId}", {
        params: { path: { tripId } },
        body: { archived: false },
      });
      if (error) {
        throw new Error(extractApiError(error, "Could not restore trip"));
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["trips"] });
      pushToast("Trip restored", "success");
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Could not restore trip"), "error");
    },
  });

  function handleHeroSearchSubmit(e: FormEvent) {
    e.preventDefault();
    const q = heroSearch.trim();
    if (q) {
      onNavigate(`/explore?q=${encodeURIComponent(q)}`);
    } else {
      onNavigate("/explore");
    }
  }

  function handleOpenIngest() {
    if (editableActiveTrips.length === 0) {
      pushToast("Create a trip first to paste bookings or places", "info");
      setCreateTripOpen(true);
      return;
    }
    if (!ingestTripId) {
      setIngestTripId(editableActiveTrips[0]!.id);
    }
    setIngestOpen(true);
  }

  return (
    <div className="min-h-screen w-full bg-[var(--bg-canvas)]">
      {/* Lush Photo Hero */}
      <header className="relative h-[340px] w-full overflow-hidden sm:h-[400px]">
        <img
          src={HOME_HERO_IMAGE_URL}
          alt="Mountain lake landscape at sunrise"
          className="h-full w-full object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-slate-950/55 via-slate-950/30 to-slate-950/80"
        />

        <div className="relative z-10 mx-auto flex h-full max-w-5xl flex-col justify-between px-4 pt-5 pb-12 sm:px-6 sm:pb-14">
          {/* Top Hero Chrome */}
          <div className="flex items-center justify-between gap-3">
            <div className="liquid-chrome-hero flex items-center gap-2.5 px-3.5 py-1.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20 text-white">
                <Compass className="h-3.5 w-3.5" />
              </span>
              <span className="text-xs font-semibold tracking-wide text-white">
                {meta?.instanceName || "Meridian"}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setCreateTripOpen(true)}
              className="liquid-chrome-hero flex items-center gap-1.5 px-4 py-2 text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Trip</span>
            </button>
          </div>

          {/* Editorial Headline & Floating Liquid Glass Search Pill */}
          <div className="space-y-4">
            <div className="max-w-xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/80">
                {user ? `Welcome back, ${user.name.split(" ")[0]}` : "Travel Journal"}
              </p>
              <h1 className="editorial-serif mt-1.5 text-3xl leading-[1.1] font-medium tracking-tight text-white sm:text-5xl">
                Every journey has a story
              </h1>
            </div>

            <form
              onSubmit={handleHeroSearchSubmit}
              className="liquid-chrome-hero flex max-w-lg items-center gap-2 px-3.5 py-1.5"
            >
              <Search className="h-4 w-4 shrink-0 text-white/80" />
              <input
                type="search"
                value={heroSearch}
                onChange={(e) => setHeroSearch(e.target.value)}
                placeholder="Search places or cities..."
                aria-label="Search places or cities"
                className="min-w-0 flex-1 bg-transparent py-1.5 text-sm text-white placeholder-white/70 outline-none"
              />
              <button
                type="submit"
                className="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-white/90"
              >
                Explore
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* Solid Rounded Editorial Content Sheet */}
      <main className="relative z-20 -mt-6 rounded-t-[28px] bg-[var(--bg-canvas)] px-4 pt-7 pb-32 sm:px-6">
        <div className="mx-auto max-w-5xl space-y-9">
          {/* Quick Actions */}
          <section aria-label="Quick actions" className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
            <button
              type="button"
              onClick={() => setCreateTripOpen(true)}
              className="glass-card glass-card-interactive flex items-center gap-3 p-3.5 text-left"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--ink-primary)] text-[var(--ink-fg)]">
                <Plus className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold sm:text-sm">New Trip</p>
                <p className="hidden truncate text-[11px] text-[var(--glass-text-muted)] sm:block">
                  Start an itinerary
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={handleOpenIngest}
              className="glass-card glass-card-interactive flex items-center gap-3 p-3.5 text-left"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--glass-accent-border)] bg-[var(--glass-accent-bg)] text-[var(--glass-accent)]">
                <Sparkles className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold sm:text-sm">Paste Anything</p>
                <p className="hidden truncate text-[11px] text-[var(--glass-text-muted)] sm:block">
                  Extract bookings & stops
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("/explore")}
              className="glass-card glass-card-interactive flex items-center gap-3 p-3.5 text-left"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--card-bg-subtle)] text-[var(--glass-text)]">
                <Globe2 className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold sm:text-sm">Explore</p>
                <p className="hidden truncate text-[11px] text-[var(--glass-text-muted)] sm:block">
                  Cities & curated guides
                </p>
              </div>
            </button>
          </section>

          {tripsQuery.isLoading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="glass-card h-56 animate-pulse bg-[var(--card-bg-subtle)]"
                />
              ))}
            </div>
          ) : tripsQuery.isError ? (
            <GlassPanel className="p-6 text-center">
              <p className="text-sm font-medium text-[var(--glass-danger)]">
                {extractApiError(tripsQuery.error, "Could not load your trips")}
              </p>
            </GlassPanel>
          ) : trips.length === 0 ? (
            <GlassPanel className="p-8 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--glass-accent-border)] bg-[var(--glass-accent-bg)] text-[var(--glass-accent)]">
                <Compass className="h-7 w-7" />
              </div>
              <h2 className="editorial-serif text-2xl font-medium tracking-tight">
                Plan your first trip
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-[var(--glass-text-muted)]">
                Build a day-by-day editorial itinerary, organize bookings in your wallet, split
                group expenses, and open the interactive map whenever you need routes.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <GlassButton variant="primary" size="lg" onClick={() => setCreateTripOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Create First Trip
                </GlassButton>
                <GlassButton size="lg" onClick={() => onNavigate("/explore")}>
                  <Globe2 className="h-4 w-4" />
                  Explore Destinations
                </GlassButton>
              </div>
            </GlassPanel>
          ) : (
            <>
              {/* Featured Active Trips Horizontal Photo Strip */}
              {activeTrips.length > 0 ? (
                <section className="space-y-3.5">
                  <div className="flex items-end justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--glass-text-subtle)]">
                        Active Journeys
                      </p>
                      <h2 className="editorial-serif text-2xl font-medium tracking-tight">
                        Upcoming & Recent
                      </h2>
                    </div>
                    <span className="text-xs text-[var(--glass-text-muted)]">
                      {activeTrips.length} {activeTrips.length === 1 ? "trip" : "trips"}
                    </span>
                  </div>

                  <div className="glass-no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6">
                    {activeTrips.map((trip) => {
                      const coverUrl = coverUrlForTrip(
                        trip.title,
                        trip.destination,
                        trip.coverImageUrl,
                      );
                      return (
                        <button
                          key={trip.id}
                          type="button"
                          onClick={() => onNavigate(`/trips/${trip.id}`)}
                          className="group relative aspect-[3/4] w-56 shrink-0 overflow-hidden rounded-[22px] border border-[var(--card-border)] text-left shadow-md transition duration-300 hover:-translate-y-1 hover:shadow-xl sm:w-64"
                        >
                          <img
                            src={coverUrl}
                            alt={trip.title}
                            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                          />
                          <div
                            aria-hidden="true"
                            className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-slate-950/25"
                          />

                          <div className="absolute inset-x-3.5 top-3.5 flex items-center justify-between gap-2">
                            <span className="liquid-chrome-hero px-2.5 py-1 text-[10px] font-semibold">
                              {trip.dayCount} {trip.dayCount === 1 ? "day" : "days"}
                            </span>
                            <span className="liquid-chrome-hero px-2.5 py-1 text-[10px] font-semibold">
                              {trip.stopCount} {trip.stopCount === 1 ? "stop" : "stops"}
                            </span>
                          </div>

                          <div className="absolute inset-x-4 bottom-4 space-y-1">
                            {trip.destination ? (
                              <p className="truncate text-[11px] font-semibold uppercase tracking-[0.14em] text-white/80">
                                {trip.destination}
                              </p>
                            ) : null}
                            <h3 className="editorial-serif line-clamp-2 text-xl leading-snug font-medium text-white">
                              {trip.title}
                            </h3>
                            {trip.startDate ? (
                              <p className="flex items-center gap-1 text-[11px] text-white/80">
                                <Calendar className="h-3 w-3 shrink-0" />
                                <span>
                                  {formatDateShort(trip.startDate)}
                                  {trip.endDate ? ` - ${formatDateShort(trip.endDate)}` : ""}
                                </span>
                              </p>
                            ) : null}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ) : null}

              {/* Detailed Trip Cards Grid */}
              {activeTrips.length > 0 ? (
                <section className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h2 className="editorial-serif text-xl font-medium tracking-tight">
                      All Active Trips
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {activeTrips.map((trip) => {
                      const coverUrl = coverUrlForTrip(
                        trip.title,
                        trip.destination,
                        trip.coverImageUrl,
                      );
                      return (
                        <button
                          key={trip.id}
                          type="button"
                          onClick={() => onNavigate(`/trips/${trip.id}`)}
                          className="glass-card glass-card-interactive flex flex-col overflow-hidden text-left"
                        >
                          <div className="relative h-32 w-full overflow-hidden">
                            <img
                              src={coverUrl}
                              alt={trip.title}
                              className="h-full w-full object-cover"
                            />
                            <div
                              aria-hidden="true"
                              className="absolute inset-0 bg-gradient-to-t from-slate-950/55 via-transparent to-transparent"
                            />
                            <div className="absolute right-3 bottom-2.5 flex items-center gap-1.5">
                              <span className="liquid-chrome-hero px-2.5 py-0.5 text-[10px] font-semibold capitalize">
                                {trip.role}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                            <div className="space-y-1">
                              <div className="flex items-start justify-between gap-2">
                                <h3 className="editorial-serif line-clamp-1 text-lg font-medium tracking-tight">
                                  {trip.title}
                                </h3>
                                <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-[var(--glass-text-subtle)]" />
                              </div>
                              {trip.subtitle ? (
                                <p className="line-clamp-1 text-xs text-[var(--glass-text-muted)]">
                                  {trip.subtitle}
                                </p>
                              ) : null}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--glass-text-muted)]">
                              {trip.destination ? (
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="h-3 w-3 text-[var(--glass-accent)]" />
                                  {trip.destination}
                                </span>
                              ) : null}
                              {trip.startDate ? (
                                <span className="inline-flex items-center gap-1">
                                  <Calendar className="h-3 w-3" />
                                  {formatDateShort(trip.startDate)}
                                  {trip.endDate ? ` - ${formatDateShort(trip.endDate)}` : ""}
                                </span>
                              ) : null}
                            </div>

                            <div className="flex items-center justify-between border-t border-[var(--card-border)] pt-2.5 text-[11px] text-[var(--glass-text-subtle)]">
                              <span>
                                {trip.dayCount} days - {trip.stopCount} stops
                              </span>
                              {trip.budgetCents !== null ? (
                                <span className="font-medium text-[var(--glass-text-muted)]">
                                  {formatMoney(trip.budgetCents, trip.currency)}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ) : null}

              {/* Archived Section */}
              {archivedTrips.length > 0 ? (
                <section className="space-y-3 border-t border-[var(--card-border)] pt-6">
                  <button
                    type="button"
                    onClick={() => setShowArchived((prev) => !prev)}
                    className="flex items-center gap-2 text-xs font-semibold text-[var(--glass-text-muted)] hover:text-[var(--glass-text)]"
                  >
                    <Archive className="h-4 w-4" />
                    <span>
                      {showArchived ? "Hide" : "Show"} Archived Trips ({archivedTrips.length})
                    </span>
                  </button>

                  {showArchived ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {archivedTrips.map((trip) => (
                        <div
                          key={trip.id}
                          className="glass-card flex items-center justify-between gap-3 p-4"
                        >
                          <button
                            type="button"
                            onClick={() => onNavigate(`/trips/${trip.id}`)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="flex items-center gap-2">
                              <p className="truncate text-sm font-semibold">{trip.title}</p>
                              <GlassBadge tone="neutral">Archived</GlassBadge>
                            </div>
                            <p className="mt-0.5 truncate text-xs text-[var(--glass-text-muted)]">
                              {trip.destination || "No destination"}
                              {trip.startDate ? ` - ${formatDateShort(trip.startDate)}` : ""}
                            </p>
                          </button>

                          {trip.role === "owner" ? (
                            <GlassButton
                              size="sm"
                              onClick={() => unarchiveMutation.mutate(trip.id)}
                              disabled={unarchiveMutation.isPending}
                              title="Restore trip"
                            >
                              <ArchiveRestore className="h-3.5 w-3.5" />
                              Restore
                            </GlassButton>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  ) : null}
                </section>
              ) : null}
            </>
          )}
        </div>
      </main>

      <CreateTripModal
        open={createTripOpen}
        onClose={() => setCreateTripOpen(false)}
        onCreated={(trip) => {
          setCreateTripOpen(false);
          onNavigate(`/trips/${trip.id}`);
        }}
      />

      {ingestOpen && resolvedIngestTripId ? (
        <div className="relative z-50">
          {editableActiveTrips.length > 1 ? (
            <div className="fixed top-4 left-1/2 z-[55] -translate-x-1/2">
              <div className="liquid-chrome flex items-center gap-2 px-3 py-1.5 text-xs">
                <span className="font-medium text-[var(--glass-text-muted)]">Target trip:</span>
                <GlassSelect
                  aria-label="Target trip for ingest"
                  value={resolvedIngestTripId}
                  onChange={(e) => setIngestTripId(e.target.value)}
                  className="w-auto rounded-full py-1 text-xs"
                >
                  {editableActiveTrips.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </GlassSelect>
              </div>
            </div>
          ) : null}
          <SmartIngestModal
            open={ingestOpen}
            tripId={resolvedIngestTripId}
            days={ingestDaysQuery.data ?? []}
            defaultDayId={null}
            aiEnabled={meta?.features.aiIngestEnabled ?? false}
            onClose={() => setIngestOpen(false)}
          />
        </div>
      ) : null}
    </div>
  );
}
