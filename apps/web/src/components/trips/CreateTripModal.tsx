import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, MapPin } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { api, extractApiError } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import type { GeoPlace, Trip } from "../../lib/types";
import { GlassButton, GlassInput, GlassModal } from "../glass/primitives";
import { useToast } from "../glass/Toast";

export interface CreateTripPrefill {
  title?: string;
  subtitle?: string;
  destination?: string;
  centerLat?: number | null;
  centerLng?: number | null;
  startDate?: string;
  endDate?: string;
  coverImageUrl?: string | null;
}

export interface CreateTripModalProps {
  open: boolean;
  initialValues?: CreateTripPrefill | null;
  onClose: () => void;
  onCreated: (trip: Trip) => void;
}

function getDefaultTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function CreateTripModal({ open, initialValues, onClose, onCreated }: CreateTripModalProps) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { pushToast } = useToast();

  const defaultCurrency = user?.homeCurrency || "USD";

  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [destination, setDestination] = useState("");
  const [centerLat, setCenterLat] = useState<number | null>(null);
  const [centerLng, setCenterLng] = useState<number | null>(null);
  const [coverImageUrl, setCoverImageUrl] = useState<string | null>(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [currency, setCurrency] = useState(defaultCurrency);
  const [budget, setBudget] = useState("");
  const [timezone, setTimezone] = useState(getDefaultTimezone);

  const [debouncedDest, setDebouncedDest] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(initialValues?.title ?? "");
    setSubtitle(initialValues?.subtitle ?? "");
    setDestination(initialValues?.destination ?? "");
    setCenterLat(initialValues?.centerLat ?? null);
    setCenterLng(initialValues?.centerLng ?? null);
    setCoverImageUrl(initialValues?.coverImageUrl ?? null);
    setStartDate(initialValues?.startDate ?? "");
    setEndDate(initialValues?.endDate ?? "");
    setCurrency(defaultCurrency);
    setBudget("");
    setTimezone(getDefaultTimezone());
    setShowSuggestions(false);
  }, [open, initialValues, defaultCurrency]);

  useEffect(() => {
    const trimmed = destination.trim();
    if (trimmed.length < 2) {
      setDebouncedDest("");
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedDest(trimmed);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [destination]);

  const geoQuery = useQuery({
    queryKey: ["geo", "search", "destination", debouncedDest],
    enabled: open && showSuggestions && debouncedDest.length >= 2,
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/geo/search", {
        params: { query: { q: debouncedDest, limit: 5 } },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to search destinations"));
      }
      return data.places;
    },
  });

  const resetForm = () => {
    setTitle("");
    setSubtitle("");
    setDestination("");
    setCenterLat(null);
    setCenterLng(null);
    setCoverImageUrl(null);
    setStartDate("");
    setEndDate("");
    setCurrency(defaultCurrency);
    setBudget("");
    setTimezone(getDefaultTimezone());
    setShowSuggestions(false);
  };

  const createMutation = useMutation({
    mutationFn: async () => {
      const cleanCurrency = currency.trim().toUpperCase().slice(0, 3) || "USD";
      const parsedBudget = budget.trim() ? Number.parseFloat(budget) : Number.NaN;
      const budgetCents =
        Number.isFinite(parsedBudget) && parsedBudget >= 0 ? Math.round(parsedBudget * 100) : null;

      const { data, error } = await api.POST("/api/v1/trips", {
        body: {
          title: title.trim(),
          subtitle: subtitle.trim() || null,
          destination: destination.trim() || null,
          centerLat,
          centerLng,
          coverImageUrl,
          startDate: startDate || null,
          endDate: endDate || null,
          currency: cleanCurrency,
          budgetCents,
          timezone: timezone.trim() || "UTC",
        },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Could not create trip"));
      }
      return data.trip;
    },
    onSuccess: (trip) => {
      void queryClient.invalidateQueries({ queryKey: ["trips"] });
      pushToast(`Created "${trip.title}"`, "success");
      resetForm();
      onCreated(trip);
      onClose();
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Could not create trip"), "error");
    },
  });

  const handleSelectPlace = (place: GeoPlace) => {
    const labelParts = [place.name, place.city !== place.name ? place.city : null, place.country]
      .filter(Boolean)
      .slice(0, 3);
    setDestination(labelParts.join(", ") || place.name);
    setCenterLat(place.lat);
    setCenterLng(place.lng);
    setShowSuggestions(false);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      pushToast("Please enter a trip title", "error");
      return;
    }
    createMutation.mutate();
  };

  return (
    <GlassModal
      open={open}
      onClose={onClose}
      title="Create a new trip"
      subtitle="Set your destination and dates to auto-generate day buckets"
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="create-trip-title" className="mb-1.5 block text-xs font-medium">
            Title *
          </label>
          <GlassInput
            id="create-trip-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Autumn in Lisbon"
            required
          />
        </div>

        <div>
          <label htmlFor="create-trip-subtitle" className="mb-1.5 block text-xs font-medium">
            Subtitle
          </label>
          <GlassInput
            id="create-trip-subtitle"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="Pastel de nata & coastal trains"
          />
        </div>

        <div className="relative">
          <label htmlFor="create-trip-destination" className="mb-1.5 block text-xs font-medium">
            Destination
          </label>
          <GlassInput
            id="create-trip-destination"
            value={destination}
            onChange={(e) => {
              setDestination(e.target.value);
              setCenterLat(null);
              setCenterLng(null);
              setShowSuggestions(true);
            }}
            onFocus={() => setShowSuggestions(true)}
            placeholder="Search a city or region..."
          />
          {centerLat !== null && centerLng !== null ? (
            <p className="mt-1 flex items-center gap-1 text-[11px] text-[var(--glass-success)]">
              <MapPin className="h-3 w-3" />
              Map center pinned ({centerLat.toFixed(3)}, {centerLng.toFixed(3)})
            </p>
          ) : null}

          {showSuggestions && debouncedDest.length >= 2 ? (
            <div className="glass-surface absolute inset-x-0 top-full z-20 mt-1.5 max-h-48 overflow-y-auto p-1.5">
              {geoQuery.isFetching ? (
                <div className="flex items-center gap-2 px-3 py-2 text-xs text-[var(--glass-text-muted)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Searching places...
                </div>
              ) : (geoQuery.data ?? []).length === 0 ? (
                <p className="px-3 py-2 text-xs text-[var(--glass-text-muted)]">
                  No matching destinations
                </p>
              ) : (
                (geoQuery.data ?? []).map((place, idx) => (
                  <button
                    key={`${place.externalPlaceId ?? place.name}-${idx}`}
                    type="button"
                    onClick={() => handleSelectPlace(place)}
                    className="flex w-full items-start gap-2 rounded-xl px-2.5 py-2 text-left text-xs hover:bg-[var(--glass-bg-hover)]"
                  >
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--glass-accent)]" />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{place.name}</p>
                      <p className="truncate text-[11px] text-[var(--glass-text-muted)]">
                        {[place.city, place.country, place.address].filter(Boolean).join(" - ")}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="create-trip-start" className="mb-1.5 block text-xs font-medium">
              Start Date
            </label>
            <GlassInput
              id="create-trip-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="create-trip-end" className="mb-1.5 block text-xs font-medium">
              End Date
            </label>
            <GlassInput
              id="create-trip-end"
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label htmlFor="create-trip-currency" className="mb-1.5 block text-xs font-medium">
              Currency
            </label>
            <GlassInput
              id="create-trip-currency"
              value={currency}
              maxLength={3}
              onChange={(e) => setCurrency(e.target.value.toUpperCase())}
              placeholder="USD"
            />
          </div>
          <div>
            <label htmlFor="create-trip-budget" className="mb-1.5 block text-xs font-medium">
              Budget
            </label>
            <GlassInput
              id="create-trip-budget"
              type="number"
              min="0"
              step="0.01"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              placeholder="2500"
            />
          </div>
          <div>
            <label htmlFor="create-trip-tz" className="mb-1.5 block text-xs font-medium">
              Timezone
            </label>
            <GlassInput
              id="create-trip-tz"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              placeholder="Europe/Lisbon"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <GlassButton variant="ghost" onClick={onClose}>
            Cancel
          </GlassButton>
          <GlassButton type="submit" variant="primary" disabled={createMutation.isPending}>
            {createMutation.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Creating...
              </>
            ) : (
              "Create Trip"
            )}
          </GlassButton>
        </div>
      </form>
    </GlassModal>
  );
}
