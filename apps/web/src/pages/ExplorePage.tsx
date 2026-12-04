import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Compass, Loader2, MapPin, Plus, Search, Sparkles } from "lucide-react";
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  EmptyState,
  GlassBadge,
  GlassButton,
  GlassInput,
  GlassPanel,
  GlassSelect,
} from "../components/glass/primitives";
import { useToast } from "../components/glass/Toast";
import { CreateTripModal, type CreateTripPrefill } from "../components/trips/CreateTripModal";
import { api, extractApiError } from "../lib/api";
import { CURATED_DESTINATIONS, type CuratedDestination } from "../lib/covers";
import { type GeoPlace, STOP_CATEGORY_META, type TripListItem } from "../lib/types";

export interface ExplorePageProps {
  searchQueryString: string;
  onNavigate: (path: string) => void;
}

function getInitialQuery(searchStr: string): string {
  const params = new URLSearchParams(searchStr);
  return params.get("q")?.trim() ?? "";
}

function addDaysIso(base: Date, daysToAdd: number): string {
  const d = new Date(base.getTime());
  d.setUTCDate(d.getUTCDate() + daysToAdd);
  return d.toISOString().slice(0, 10);
}

export function ExplorePage({ searchQueryString, onNavigate }: ExplorePageProps) {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const resultsRef = useRef<HTMLDivElement | null>(null);

  const [inputText, setInputText] = useState(() => getInitialQuery(searchQueryString));
  const [activeSearch, setActiveSearch] = useState(() => getInitialQuery(searchQueryString));
  const [selectedTripId, setSelectedTripId] = useState<string>("");
  const [createPrefill, setCreatePrefill] = useState<CreateTripPrefill | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);

  useEffect(() => {
    const q = getInitialQuery(searchQueryString);
    if (q) {
      setInputText(q);
      setActiveSearch(q);
    }
  }, [searchQueryString]);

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

  const editableTrips = useMemo(
    () =>
      (tripsQuery.data ?? []).filter(
        (t) => t.archivedAt === null && (t.role === "owner" || t.role === "editor"),
      ),
    [tripsQuery.data],
  );

  const targetTripId = useMemo(() => {
    if (selectedTripId && editableTrips.some((t) => t.id === selectedTripId)) {
      return selectedTripId;
    }
    return editableTrips[0]?.id ?? "";
  }, [selectedTripId, editableTrips]);

  const searchQuery = useQuery({
    queryKey: ["geo", "explore-search", activeSearch],
    enabled: activeSearch.trim().length >= 2,
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/geo/search", {
        params: { query: { q: activeSearch.trim(), limit: 12 } },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Place search failed"));
      }
      return data.places;
    },
  });

  const saveStopMutation = useMutation({
    mutationFn: async (input: { tripId: string; place: GeoPlace }) => {
      const address =
        input.place.address ??
        ([input.place.city, input.place.country].filter(Boolean).join(", ") || null);
      const { data, error } = await api.POST("/api/v1/trips/{tripId}/stops", {
        params: { path: { tripId: input.tripId } },
        body: {
          dayId: null,
          name: input.place.name,
          category: input.place.category,
          address,
          lat: input.place.lat,
          lng: input.place.lng,
          externalPlaceId: input.place.externalPlaceId ?? null,
        },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Could not save place to trip"));
      }
      return { stop: data.stop, tripId: input.tripId };
    },
    onSuccess: ({ stop, tripId }) => {
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId, "stops"] });
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId, "detail"] });
      void queryClient.invalidateQueries({ queryKey: ["trips"] });
      const tripTitle = editableTrips.find((t) => t.id === tripId)?.title ?? "trip";
      pushToast(`Saved "${stop.name}" to ${tripTitle} Inbox`, "success");
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Could not save place"), "error");
    },
  });

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (trimmed.length < 2) {
      pushToast("Enter at least 2 characters to search", "info");
      return;
    }
    setActiveSearch(trimmed);
  }

  function handlePlanDestination(dest: CuratedDestination) {
    const start = new Date();
    start.setUTCDate(start.getUTCDate() + 14);
    const startDate = start.toISOString().slice(0, 10);
    const endDate = addDaysIso(start, dest.suggestedDays - 1);

    setCreatePrefill({
      title: `${dest.name} Escape`,
      subtitle: dest.tagline,
      destination: `${dest.name}, ${dest.country}`,
      centerLat: dest.lat,
      centerLng: dest.lng,
      coverImageUrl: dest.imageUrl,
      startDate,
      endDate,
    });
    setCreateModalOpen(true);
  }

  function handleExploreSpots(dest: CuratedDestination) {
    setInputText(dest.name);
    setActiveSearch(dest.name);
    resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const places = searchQuery.data ?? [];

  return (
    <div className="min-h-screen w-full bg-[var(--bg-canvas)] px-4 pt-8 pb-32 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-8">
        {/* Editorial Header */}
        <header className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--glass-text-subtle)]">
            Discovery
          </p>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="editorial-serif text-3xl font-medium tracking-tight sm:text-4xl">
                Explore destinations
              </h1>
              <p className="mt-1 text-sm text-[var(--glass-text-muted)]">
                Browse curated editorial guides or search any city, museum, cafe, or landmark via
                Photon.
              </p>
            </div>
          </div>
        </header>

        {/* Search & Save Target Strip */}
        <GlassPanel className="space-y-3 p-4 sm:p-5">
          <form onSubmit={handleSearchSubmit} className="flex flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--glass-text-subtle)]" />
              <GlassInput
                type="search"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Search cities, landmarks, restaurants..."
                aria-label="Search places via Photon"
                className="pl-10"
              />
            </div>

            {editableTrips.length > 0 ? (
              <div className="flex items-center gap-2 sm:w-64">
                <GlassSelect
                  aria-label="Save stops to trip"
                  value={targetTripId}
                  onChange={(e) => setSelectedTripId(e.target.value)}
                  className="text-xs"
                >
                  {editableTrips.map((t) => (
                    <option key={t.id} value={t.id}>
                      Save to: {t.title}
                    </option>
                  ))}
                </GlassSelect>
              </div>
            ) : null}

            <GlassButton type="submit" variant="primary" size="md">
              <Search className="h-4 w-4" />
              Search
            </GlassButton>
          </form>

          {editableTrips.length === 0 && !tripsQuery.isLoading ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg-subtle)] px-3.5 py-2.5 text-xs">
              <span className="text-[var(--glass-text-muted)]">
                Create a trip so you can save discovered places directly to an itinerary.
              </span>
              <GlassButton
                size="sm"
                variant="primary"
                onClick={() => {
                  setCreatePrefill(null);
                  setCreateModalOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                New Trip
              </GlassButton>
            </div>
          ) : null}
        </GlassPanel>

        {/* Live Photon Search Results */}
        <section ref={resultsRef} className="space-y-3.5">
          {activeSearch.trim().length >= 2 ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <h2 className="editorial-serif text-xl font-medium tracking-tight">
                  Places matching "{activeSearch}"
                </h2>
                {targetTripId ? (
                  <button
                    type="button"
                    onClick={() => onNavigate(`/trips/${targetTripId}`)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--glass-accent)] hover:underline"
                  >
                    <span>Open target trip</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>

              {searchQuery.isFetching ? (
                <div className="glass-card flex items-center justify-center gap-2.5 p-8 text-sm text-[var(--glass-text-muted)]">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--glass-accent)]" />
                  <span>Searching Photon places...</span>
                </div>
              ) : searchQuery.isError ? (
                <div className="glass-card p-6 text-center text-xs text-[var(--glass-danger)]">
                  {extractApiError(searchQuery.error, "Could not search places")}
                </div>
              ) : places.length === 0 ? (
                <EmptyState
                  icon={<MapPin className="h-5 w-5" />}
                  title="No places found"
                  description={`Try another query or click one of the curated destinations below.`}
                />
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {places.map((place, idx) => {
                    const catMeta = STOP_CATEGORY_META[place.category] ?? STOP_CATEGORY_META.other;
                    const subtitle =
                      place.address ||
                      [place.city, place.country].filter(Boolean).join(", ") ||
                      (place.lat !== null && place.lng !== null
                        ? `${place.lat.toFixed(3)}, ${place.lng.toFixed(3)}`
                        : "Destination");

                    return (
                      <div
                        key={`${place.externalPlaceId ?? place.name}-${idx}`}
                        className="glass-card flex items-start justify-between gap-3 p-4"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--card-bg-subtle)] text-[var(--glass-accent)]">
                            <MapPin className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="truncate text-sm font-semibold">{place.name}</h3>
                              <GlassBadge tone="neutral">{catMeta.label}</GlassBadge>
                            </div>
                            <p className="line-clamp-2 text-xs text-[var(--glass-text-muted)]">
                              {subtitle}
                            </p>
                          </div>
                        </div>

                        {targetTripId ? (
                          <GlassButton
                            size="sm"
                            variant="primary"
                            disabled={saveStopMutation.isPending}
                            onClick={() =>
                              saveStopMutation.mutate({
                                tripId: targetTripId,
                                place,
                              })
                            }
                            className="shrink-0"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Save to Trip
                          </GlassButton>
                        ) : (
                          <GlassButton
                            size="sm"
                            onClick={() => {
                              setCreatePrefill({
                                title: `Trip to ${place.city || place.name}`,
                                destination:
                                  [place.city, place.country].filter(Boolean).join(", ") ||
                                  place.name,
                                centerLat: place.lat,
                                centerLng: place.lng,
                              });
                              setCreateModalOpen(true);
                            }}
                            className="shrink-0"
                          >
                            Plan Trip
                          </GlassButton>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : null}
        </section>

        {/* Curated Editorial Destination Photo Cards */}
        <section className="space-y-4">
          <div className="flex items-end justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--glass-text-subtle)]">
                Curated Field Notes
              </p>
              <h2 className="editorial-serif text-2xl font-medium tracking-tight">
                Featured Destinations
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {CURATED_DESTINATIONS.map((dest) => (
              <article
                key={dest.name}
                className="glass-card glass-card-interactive flex flex-col overflow-hidden"
              >
                <div className="relative h-48 w-full overflow-hidden">
                  <img
                    src={dest.imageUrl}
                    alt={`${dest.name}, ${dest.country}`}
                    className="h-full w-full object-cover transition duration-500 hover:scale-105"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent"
                  />
                  <div className="absolute top-3 right-3">
                    <span className="liquid-chrome-hero px-2.5 py-1 text-[10px] font-semibold">
                      {dest.suggestedDays} days suggested
                    </span>
                  </div>
                  <div className="absolute inset-x-4 bottom-3.5">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/80">
                      {dest.country}
                    </p>
                    <h3 className="editorial-serif text-2xl font-medium text-white">{dest.name}</h3>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between gap-4 p-4">
                  <p className="text-xs leading-relaxed text-[var(--glass-text-muted)]">
                    {dest.tagline}
                  </p>

                  <div className="flex items-center gap-2">
                    <GlassButton
                      size="sm"
                      variant="primary"
                      onClick={() => handlePlanDestination(dest)}
                      className="flex-1"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Plan Trip
                    </GlassButton>
                    <GlassButton
                      size="sm"
                      onClick={() => handleExploreSpots(dest)}
                      className="flex-1"
                    >
                      <Compass className="h-3.5 w-3.5" />
                      Explore Spots
                    </GlassButton>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>

      <CreateTripModal
        open={createModalOpen}
        initialValues={createPrefill}
        onClose={() => {
          setCreateModalOpen(false);
          setCreatePrefill(null);
        }}
        onCreated={(trip) => {
          setCreateModalOpen(false);
          setCreatePrefill(null);
          onNavigate(`/trips/${trip.id}`);
        }}
      />
    </div>
  );
}
