import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Clock,
  GripVertical,
  Inbox,
  Loader2,
  MapPin,
  Navigation,
  Pencil,
  Plus,
  Route,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { api, extractApiError } from "../../lib/api";
import {
  type Day,
  formatDateShort,
  formatDistance,
  formatDuration,
  type GeoPlace,
  type GeoRoute,
  getDayColor,
  STOP_CATEGORY_META,
  type Stop,
  type StopCategory,
  type TripDetail,
} from "../../lib/types";
import {
  EmptyState,
  GlassBadge,
  GlassButton,
  GlassInput,
  GlassSelect,
  GlassTextarea,
} from "../glass/primitives";
import { useToast } from "../glass/Toast";

export interface ItineraryTabProps {
  trip: TripDetail;
  days: Day[];
  stops: Stop[];
  activeDayId: string | null | "all";
  selectedStopId: string | null;
  route: GeoRoute | null;
  canEdit: boolean;
  onSelectDay: (dayId: string | null | "all") => void;
  onSelectStop: (stopId: string | null) => void;
}

const STOP_CATEGORIES = Object.keys(STOP_CATEGORY_META) as StopCategory[];

interface StopCardProps {
  stop: Stop;
  dayColor: string;
  days: Day[];
  selected: boolean;
  sortable: boolean;
  canEdit: boolean;
  onSelect: () => void;
  onToggleVisited: () => void;
  onMoveToDay: (nextDayId: string | null) => void;
}

function SortableStopCard({
  stop,
  dayColor,
  days,
  selected,
  sortable,
  canEdit,
  onSelect,
  onToggleVisited,
  onMoveToDay,
}: StopCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: stop.id,
    disabled: !sortable || !canEdit,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.65 : 1,
  };

  const catMeta = STOP_CATEGORY_META[stop.category] ?? STOP_CATEGORY_META.other;
  const isInbox = stop.dayId === null;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`glass-card glass-card-interactive flex items-start gap-2.5 p-3 ${
        selected ? "ring-1 ring-sky-400/70 bg-[var(--glass-bg-active)]" : ""
      }`}
    >
      {sortable && canEdit ? (
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Reorder ${stop.name}`}
          title="Drag to reorder"
          className="mt-1 shrink-0 cursor-grab rounded-lg p-1 text-[var(--glass-text-subtle)] hover:bg-white/10 hover:text-[var(--glass-text)] active:cursor-grabbing"
        >
          <GripVertical className="h-4 w-4" />
        </button>
      ) : null}

      <button
        type="button"
        onClick={onSelect}
        className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
      >
        <span
          className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-slate-950 shadow-sm"
          style={{ backgroundColor: dayColor }}
        >
          {isInbox ? <MapPin className="h-3.5 w-3.5" /> : stop.position + 1}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p
              className={`truncate text-sm font-medium ${
                stop.visited ? "line-through opacity-70" : ""
              }`}
            >
              {stop.name}
            </p>
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--glass-text-muted)]">
            <span
              className="rounded-full border border-white/15 px-2 py-0.5 text-[10px] font-medium"
              style={{ color: catMeta.color }}
            >
              {catMeta.label}
            </span>
            {stop.startTime ? (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Clock className="h-3 w-3" />
                {stop.startTime}
              </span>
            ) : null}
            {stop.durationMinutes !== null ? (
              <span className="tabular-nums">{stop.durationMinutes}m</span>
            ) : null}
          </div>

          {stop.address ? (
            <p className="mt-1 truncate text-[11px] text-[var(--glass-text-subtle)]">
              {stop.address}
            </p>
          ) : null}
        </div>
      </button>

      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <button
          type="button"
          onClick={onToggleVisited}
          disabled={!canEdit}
          aria-label={stop.visited ? `Mark ${stop.name} unvisited` : `Mark ${stop.name} visited`}
          title={stop.visited ? "Visited" : "Mark visited"}
          className={`flex h-6 w-6 items-center justify-center rounded-full border transition ${
            stop.visited
              ? "border-emerald-400/60 bg-emerald-400/20 text-emerald-300"
              : "border-white/20 bg-white/5 text-[var(--glass-text-subtle)] hover:border-white/40 hover:text-[var(--glass-text)]"
          } disabled:cursor-default disabled:opacity-60`}
        >
          <Check className="h-3.5 w-3.5" />
        </button>

        {canEdit ? (
          <select
            aria-label={`Move ${stop.name} to day`}
            value={stop.dayId ?? ""}
            onChange={(e) => onMoveToDay(e.target.value || null)}
            className="max-w-[96px] rounded-full border border-white/15 bg-white/8 px-2 py-0.5 text-[10px] text-[var(--glass-text-muted)] outline-none hover:border-white/30"
          >
            <option value="">Inbox</option>
            {days.map((d) => (
              <option key={d.id} value={d.id}>
                Day {d.dayIndex + 1}
              </option>
            ))}
          </select>
        ) : null}
      </div>
    </div>
  );
}

export function ItineraryTab({
  trip,
  days,
  stops,
  activeDayId,
  selectedStopId,
  route,
  canEdit,
  onSelectDay,
  onSelectStop,
}: ItineraryTabProps) {
  const tripId = trip.trip.id;
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const [searchText, setSearchText] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);

  const [editingDayTitle, setEditingDayTitle] = useState(false);
  const [dayTitleDraft, setDayTitleDraft] = useState("");
  const [confirmDeleteDay, setConfirmDeleteDay] = useState(false);

  const [customOpen, setCustomOpen] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customCategory, setCustomCategory] = useState<StopCategory>("sight");
  const [customStartTime, setCustomStartTime] = useState("");
  const [customNotes, setCustomNotes] = useState("");

  const sortedDays = useMemo(() => [...days].sort((a, b) => a.dayIndex - b.dayIndex), [days]);

  const daysById = useMemo(() => {
    const map = new Map<string, Day>();
    for (const d of sortedDays) {
      map.set(d.id, d);
    }
    return map;
  }, [sortedDays]);

  const activeDay = useMemo(() => {
    if (activeDayId === null || activeDayId === "all") return null;
    return daysById.get(activeDayId) ?? null;
  }, [activeDayId, daysById]);

  useEffect(() => {
    setEditingDayTitle(false);
    setConfirmDeleteDay(false);
    setDayTitleDraft(activeDay?.title ?? "");
  }, [activeDay]);

  useEffect(() => {
    const q = searchText.trim();
    if (q.length < 2) {
      setDebouncedSearch("");
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedSearch(q);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchText]);

  const geoSearchQuery = useQuery({
    queryKey: ["geo", "search", tripId, debouncedSearch],
    enabled: canEdit && searchOpen && debouncedSearch.length >= 2,
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/geo/search", {
        params: {
          query: {
            q: debouncedSearch,
            lat: trip.trip.centerLat ?? undefined,
            lng: trip.trip.centerLng ?? undefined,
            limit: 6,
          },
        },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Place search failed"));
      }
      return data.places;
    },
  });

  const bucketStops = useMemo(() => {
    if (activeDayId === "all") return [];
    return stops.filter((s) => s.dayId === activeDayId).sort((a, b) => a.position - b.position);
  }, [stops, activeDayId]);

  const [orderedBucketStops, setOrderedBucketStops] = useState<Stop[]>(bucketStops);
  useEffect(() => {
    setOrderedBucketStops(bucketStops);
  }, [bucketStops]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const addStopMutation = useMutation({
    mutationFn: async (input: {
      name: string;
      category?: StopCategory;
      address?: string | null;
      lat?: number | null;
      lng?: number | null;
      externalPlaceId?: string | null;
      startTime?: string | null;
      notes?: string | null;
    }) => {
      const targetDayId = activeDayId !== null && activeDayId !== "all" ? activeDayId : null;
      const { data, error } = await api.POST("/api/v1/trips/{tripId}/stops", {
        params: { path: { tripId } },
        body: {
          dayId: targetDayId,
          name: input.name,
          category: input.category,
          address: input.address ?? null,
          lat: input.lat ?? null,
          lng: input.lng ?? null,
          externalPlaceId: input.externalPlaceId ?? null,
          startTime: input.startTime ?? null,
          notes: input.notes ?? null,
        },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Could not add stop"));
      }
      return data.stop;
    },
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId, "stops"] });
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId, "detail"] });
      void queryClient.invalidateQueries({ queryKey: ["trips"] });
      onSelectStop(created.id);
      setSearchText("");
      setDebouncedSearch("");
      setSearchOpen(false);
      setCustomName("");
      setCustomStartTime("");
      setCustomNotes("");
      setCustomOpen(false);
      pushToast(`Added "${created.name}"`, "success");
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Could not add stop"), "error");
    },
  });

  const reorderStopsMutation = useMutation({
    mutationFn: async (input: { dayId: string | null; stopIds: string[] }) => {
      const { data, error } = await api.POST("/api/v1/trips/{tripId}/stops/reorder", {
        params: { path: { tripId } },
        body: input,
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Could not reorder stops"));
      }
      return data.stops;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId, "stops"] });
    },
    onError: (err) => {
      setOrderedBucketStops(bucketStops);
      pushToast(extractApiError(err, "Could not reorder stops"), "error");
    },
  });

  const patchStopMutation = useMutation({
    mutationFn: async (input: { stopId: string; visited?: boolean; dayId?: string | null }) => {
      const { data, error } = await api.PATCH("/api/v1/trips/{tripId}/stops/{stopId}", {
        params: { path: { tripId, stopId: input.stopId } },
        body: {
          visited: input.visited,
          dayId: input.dayId,
        },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Could not update stop"));
      }
      return data.stop;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId, "stops"] });
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId, "detail"] });
      void queryClient.invalidateQueries({ queryKey: ["trips"] });
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Could not update stop"), "error");
    },
  });

  const updateDayMutation = useMutation({
    mutationFn: async (input: { dayId: string; title: string | null }) => {
      const { data, error } = await api.PATCH("/api/v1/trips/{tripId}/days/{dayId}", {
        params: { path: { tripId, dayId: input.dayId } },
        body: { title: input.title },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Could not update day"));
      }
      return data.day;
    },
    onSuccess: () => {
      setEditingDayTitle(false);
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId, "days"] });
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId, "detail"] });
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Could not update day"), "error");
    },
  });

  const optimizeDayMutation = useMutation({
    mutationFn: async (dayId: string) => {
      const { data, error } = await api.POST("/api/v1/trips/{tripId}/days/{dayId}/optimize", {
        params: { path: { tripId, dayId } },
        body: { apply: true, fixStart: false, fixEnd: false },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Route optimization failed"));
      }
      return data;
    },
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId, "stops"] });
      if (res.savedMeters > 10) {
        pushToast(`Route optimized - saved ${formatDistance(res.savedMeters)}`, "success");
      } else {
        pushToast("Route order is already optimal", "info");
      }
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Route optimization failed"), "error");
    },
  });

  const deleteDayMutation = useMutation({
    mutationFn: async (dayId: string) => {
      const { data, error } = await api.DELETE("/api/v1/trips/{tripId}/days/{dayId}", {
        params: { path: { tripId, dayId } },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Could not delete day"));
      }
      return data;
    },
    onSuccess: (res) => {
      setConfirmDeleteDay(false);
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId, "days"] });
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId, "stops"] });
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId, "detail"] });
      void queryClient.invalidateQueries({ queryKey: ["trips"] });
      onSelectDay(null);
      pushToast(
        res.movedStopCount > 0
          ? `Day removed - ${res.movedStopCount} stop(s) moved to Inbox`
          : "Day removed",
        "info",
      );
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Could not delete day"), "error");
    },
  });

  const handleSelectPlace = (place: GeoPlace) => {
    const fullAddress =
      place.address ?? ([place.city, place.country].filter(Boolean).join(", ") || null);
    addStopMutation.mutate({
      name: place.name,
      category: place.category,
      address: fullAddress,
      lat: place.lat,
      lng: place.lng,
      externalPlaceId: place.externalPlaceId,
    });
  };

  const handleCustomSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) {
      pushToast("Enter a stop name", "error");
      return;
    }
    addStopMutation.mutate({
      name: customName.trim(),
      category: customCategory,
      startTime: customStartTime.trim() || null,
      notes: customNotes.trim() || null,
    });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    if (activeDayId === "all") return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = orderedBucketStops.findIndex((s) => s.id === active.id);
    const newIndex = orderedBucketStops.findIndex((s) => s.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const reordered = arrayMove(orderedBucketStops, oldIndex, newIndex).map((s, idx) => ({
      ...s,
      position: idx,
    }));
    setOrderedBucketStops(reordered);
    reorderStopsMutation.mutate({
      dayId: activeDayId,
      stopIds: reordered.map((s) => s.id),
    });
  };

  const handleSaveDayTitle = (e: FormEvent) => {
    e.preventDefault();
    if (!activeDay) return;
    updateDayMutation.mutate({
      dayId: activeDay.id,
      title: dayTitleDraft.trim() || null,
    });
  };

  // Map geo-located stop IDs in active day to leg index so route legs align cleanly
  const legByStopId = useMemo(() => {
    const map = new Map<string, GeoRoute["legs"][number]>();
    if (!activeDay || !route || route.legs.length === 0) return map;
    const geoStops = orderedBucketStops.filter((s) => s.lat !== null && s.lng !== null);
    for (let i = 0; i < geoStops.length - 1; i++) {
      const leg = route.legs[i];
      const stop = geoStops[i];
      if (stop && leg) {
        map.set(stop.id, leg);
      }
    }
    return map;
  }, [activeDay, orderedBucketStops, route]);

  const geoCountInActiveDay = useMemo(
    () => orderedBucketStops.filter((s) => s.lat !== null && s.lng !== null).length,
    [orderedBucketStops],
  );

  const groupedAllStops = useMemo(() => {
    if (activeDayId !== "all") return [];
    const groups: Array<{
      id: string;
      dayId: string | null;
      label: string;
      sublabel?: string;
      color: string;
      items: Stop[];
    }> = [];

    for (const day of sortedDays) {
      const dayItems = stops
        .filter((s) => s.dayId === day.id)
        .sort((a, b) => a.position - b.position);
      groups.push({
        id: day.id,
        dayId: day.id,
        label: day.title ? `Day ${day.dayIndex + 1}: ${day.title}` : `Day ${day.dayIndex + 1}`,
        sublabel: day.date ? formatDateShort(day.date) : undefined,
        color: getDayColor(day),
        items: dayItems,
      });
    }

    const inboxItems = stops
      .filter((s) => s.dayId === null)
      .sort((a, b) => a.position - b.position);
    groups.push({
      id: "inbox",
      dayId: null,
      label: "Unscheduled Inbox",
      color: getDayColor(null),
      items: inboxItems,
    });

    return groups;
  }, [activeDayId, sortedDays, stops]);

  return (
    <div className="flex h-full flex-col gap-3">
      {/* Photon Place Search */}
      {canEdit ? (
        <div className="relative">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--glass-text-subtle)]" />
            <GlassInput
              value={searchText}
              onChange={(e) => {
                setSearchText(e.target.value);
                setSearchOpen(true);
              }}
              onFocus={() => setSearchOpen(true)}
              placeholder={
                activeDay
                  ? `Search places to add to Day ${activeDay.dayIndex + 1}...`
                  : "Search places to add to Inbox..."
              }
              aria-label="Search places to add"
              className="pl-9 text-xs"
            />
          </div>

          {searchOpen && debouncedSearch.length >= 2 ? (
            <div className="glass-surface absolute inset-x-0 top-full z-30 mt-1.5 max-h-64 overflow-y-auto p-1.5">
              {geoSearchQuery.isFetching ? (
                <div className="flex items-center gap-2 px-3 py-2.5 text-xs text-[var(--glass-text-muted)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Searching Photon places...
                </div>
              ) : (geoSearchQuery.data ?? []).length === 0 ? (
                <p className="px-3 py-2.5 text-xs text-[var(--glass-text-muted)]">
                  No places found for "{debouncedSearch}"
                </p>
              ) : (
                (geoSearchQuery.data ?? []).map((place, idx) => {
                  const meta = STOP_CATEGORY_META[place.category] ?? STOP_CATEGORY_META.other;
                  return (
                    <button
                      key={`${place.externalPlaceId ?? place.name}-${idx}`}
                      type="button"
                      disabled={addStopMutation.isPending}
                      onClick={() => handleSelectPlace(place)}
                      className="flex w-full items-start justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs hover:bg-white/10"
                    >
                      <div className="flex min-w-0 items-start gap-2">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--glass-accent)]" />
                        <div className="min-w-0">
                          <p className="truncate font-medium">{place.name}</p>
                          <p className="truncate text-[11px] text-[var(--glass-text-muted)]">
                            {place.address ||
                              [place.city, place.country].filter(Boolean).join(", ") ||
                              "Place"}
                          </p>
                        </div>
                      </div>
                      <span
                        className="shrink-0 rounded-full border border-white/15 px-2 py-0.5 text-[10px]"
                        style={{ color: meta.color }}
                      >
                        {meta.label}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Active Day Header */}
      {activeDay ? (
        <div className="glass-card p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: getDayColor(activeDay) }}
                />
                <span className="text-xs font-semibold tracking-wide uppercase text-[var(--glass-text-muted)]">
                  Day {activeDay.dayIndex + 1}
                </span>
                {activeDay.date ? (
                  <GlassBadge tone="neutral">{formatDateShort(activeDay.date)}</GlassBadge>
                ) : null}
              </div>

              {editingDayTitle && canEdit ? (
                <form onSubmit={handleSaveDayTitle} className="mt-2 flex items-center gap-1.5">
                  <GlassInput
                    value={dayTitleDraft}
                    onChange={(e) => setDayTitleDraft(e.target.value)}
                    placeholder="Day theme or title..."
                    aria-label="Day title"
                    className="py-1 text-xs"
                  />
                  <GlassButton
                    size="sm"
                    type="submit"
                    variant="primary"
                    disabled={updateDayMutation.isPending}
                  >
                    Save
                  </GlassButton>
                  <GlassButton
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setEditingDayTitle(false);
                      setDayTitleDraft(activeDay.title ?? "");
                    }}
                  >
                    Cancel
                  </GlassButton>
                </form>
              ) : (
                <div className="mt-1 flex items-center gap-1.5">
                  <h3 className="truncate text-sm font-semibold">
                    {activeDay.title || `Day ${activeDay.dayIndex + 1} Plan`}
                  </h3>
                  {canEdit ? (
                    <button
                      type="button"
                      onClick={() => setEditingDayTitle(true)}
                      aria-label="Edit day title"
                      title="Edit day title"
                      className="rounded-full p-1 text-[var(--glass-text-subtle)] hover:bg-white/10 hover:text-[var(--glass-text)]"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                  ) : null}
                </div>
              )}
            </div>

            {canEdit ? (
              <div className="flex shrink-0 items-center gap-1">
                <GlassButton
                  size="sm"
                  onClick={() => optimizeDayMutation.mutate(activeDay.id)}
                  disabled={geoCountInActiveDay < 2 || optimizeDayMutation.isPending}
                  title={
                    geoCountInActiveDay < 2
                      ? "Need at least 2 geo-located stops to optimize"
                      : "Optimize stop order by distance"
                  }
                >
                  {optimizeDayMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-[var(--glass-accent)]" />
                  )}
                  Optimize
                </GlassButton>
                <GlassButton
                  size="sm"
                  variant="ghost"
                  onClick={() => setConfirmDeleteDay((prev) => !prev)}
                  aria-label="Delete day"
                  title="Delete day"
                  className="h-8 w-8 rounded-full p-0 text-rose-300 hover:bg-rose-500/15"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </GlassButton>
              </div>
            ) : null}
          </div>

          {confirmDeleteDay ? (
            <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-2.5 py-2 text-xs">
              <span className="text-rose-200">Delete day? Stops move safely to Inbox.</span>
              <div className="flex shrink-0 items-center gap-1.5">
                <GlassButton size="sm" variant="ghost" onClick={() => setConfirmDeleteDay(false)}>
                  Cancel
                </GlassButton>
                <GlassButton
                  size="sm"
                  variant="danger"
                  disabled={deleteDayMutation.isPending}
                  onClick={() => deleteDayMutation.mutate(activeDay.id)}
                >
                  Delete
                </GlassButton>
              </div>
            </div>
          ) : null}

          {route && geoCountInActiveDay >= 2 ? (
            <div className="mt-2 flex items-center gap-2 text-[11px] text-[var(--glass-text-muted)]">
              <Route className="h-3.5 w-3.5 text-[var(--glass-accent)]" />
              <span>
                {formatDuration(route.durationSeconds)} · {formatDistance(route.distanceMeters)}
              </span>
              {route.isFallback ? <GlassBadge tone="warning">Straight-line</GlassBadge> : null}
            </div>
          ) : null}
        </div>
      ) : activeDayId === null ? (
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--glass-text-muted)]">
            <Inbox className="h-4 w-4" />
            <span>Unscheduled Inbox ({orderedBucketStops.length})</span>
          </div>
        </div>
      ) : null}

      {/* Stops List */}
      <div className="glass-scroll min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
        {activeDayId === "all" ? (
          groupedAllStops.every((g) => g.items.length === 0) ? (
            <EmptyState
              icon={<MapPin className="h-5 w-5" />}
              title="No stops planned yet"
              description="Search above, paste a booking, or drop a pin on the map to build your itinerary."
            />
          ) : (
            groupedAllStops.map((group) => (
              <div key={group.id} className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => onSelectDay(group.dayId)}
                  className="flex w-full items-center justify-between rounded-xl px-2 py-1 text-left text-xs font-semibold hover:bg-white/8"
                >
                  <span className="flex items-center gap-2">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: group.color }}
                    />
                    <span>{group.label}</span>
                    {group.sublabel ? (
                      <span className="font-normal text-[var(--glass-text-muted)]">
                        {group.sublabel}
                      </span>
                    ) : null}
                  </span>
                  <span className="text-[11px] font-normal text-[var(--glass-text-muted)]">
                    {group.items.length}
                  </span>
                </button>

                {group.items.length === 0 ? (
                  <p className="px-3 py-1 text-[11px] text-[var(--glass-text-subtle)]">
                    No stops yet
                  </p>
                ) : (
                  <div className="space-y-2">
                    {group.items.map((stop) => (
                      <SortableStopCard
                        key={stop.id}
                        stop={stop}
                        dayColor={group.color}
                        days={sortedDays}
                        selected={stop.id === selectedStopId}
                        sortable={false}
                        canEdit={canEdit}
                        onSelect={() => onSelectStop(stop.id)}
                        onToggleVisited={() =>
                          patchStopMutation.mutate({ stopId: stop.id, visited: !stop.visited })
                        }
                        onMoveToDay={(nextDayId) =>
                          patchStopMutation.mutate({ stopId: stop.id, dayId: nextDayId })
                        }
                      />
                    ))}
                  </div>
                )}
              </div>
            ))
          )
        ) : orderedBucketStops.length === 0 ? (
          <EmptyState
            icon={<MapPin className="h-5 w-5" />}
            title={activeDay ? `Day ${activeDay.dayIndex + 1} is empty` : "Inbox is empty"}
            description="Search for places above, drop a pin on the map, or add a custom stop below."
          />
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={orderedBucketStops.map((s) => s.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="space-y-2">
                {orderedBucketStops.map((stop) => {
                  const leg = legByStopId.get(stop.id);
                  return (
                    <div key={stop.id} className="space-y-2">
                      <SortableStopCard
                        stop={stop}
                        dayColor={getDayColor(activeDay)}
                        days={sortedDays}
                        selected={stop.id === selectedStopId}
                        sortable
                        canEdit={canEdit}
                        onSelect={() => onSelectStop(stop.id)}
                        onToggleVisited={() =>
                          patchStopMutation.mutate({ stopId: stop.id, visited: !stop.visited })
                        }
                        onMoveToDay={(nextDayId) =>
                          patchStopMutation.mutate({ stopId: stop.id, dayId: nextDayId })
                        }
                      />

                      {leg ? (
                        <div className="flex justify-center">
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/6 px-2.5 py-0.5 text-[10px] font-medium text-[var(--glass-text-muted)]">
                            <Navigation className="h-2.5 w-2.5 text-[var(--glass-accent)]" />
                            <span>
                              {formatDuration(leg.durationSeconds)} ·{" "}
                              {formatDistance(leg.distanceMeters)}
                            </span>
                          </span>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </div>

      {/* Inline + Add custom stop */}
      {canEdit ? (
        <div className="border-t border-white/12 pt-2.5">
          {!customOpen ? (
            <GlassButton
              size="sm"
              onClick={() => setCustomOpen(true)}
              className="w-full justify-center"
            >
              <Plus className="h-3.5 w-3.5" />
              Add custom stop
            </GlassButton>
          ) : (
            <form onSubmit={handleCustomSubmit} className="glass-card space-y-2.5 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Custom Stop</span>
                <button
                  type="button"
                  onClick={() => setCustomOpen(false)}
                  className="text-[11px] text-[var(--glass-text-muted)] hover:text-[var(--glass-text)]"
                >
                  Cancel
                </button>
              </div>
              <GlassInput
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Stop name *"
                className="py-1.5 text-xs"
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <GlassSelect
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value as StopCategory)}
                  aria-label="Category"
                  className="py-1.5 text-xs"
                >
                  {STOP_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {STOP_CATEGORY_META[cat].label}
                    </option>
                  ))}
                </GlassSelect>
                <GlassInput
                  type="time"
                  value={customStartTime}
                  onChange={(e) => setCustomStartTime(e.target.value)}
                  aria-label="Start time"
                  className="py-1.5 text-xs"
                />
              </div>
              <GlassTextarea
                value={customNotes}
                onChange={(e) => setCustomNotes(e.target.value)}
                placeholder="Optional notes..."
                rows={2}
                className="py-1.5 text-xs"
              />
              <GlassButton
                size="sm"
                type="submit"
                variant="primary"
                disabled={addStopMutation.isPending}
                className="w-full justify-center"
              >
                {addStopMutation.isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Adding...
                  </>
                ) : (
                  "Add Stop"
                )}
              </GlassButton>
            </form>
          )}
        </div>
      ) : null}
    </div>
  );
}
