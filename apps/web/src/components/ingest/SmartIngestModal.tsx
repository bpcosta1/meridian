import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, MapPin, Sparkles, Ticket } from "lucide-react";
import { useEffect, useState } from "react";
import { api, extractApiError } from "../../lib/api";
import {
  BOOKING_TYPE_LABELS,
  type Day,
  formatDateShort,
  formatDateTimeShort,
  formatMoney,
  type IngestResponse,
  STOP_CATEGORY_META,
} from "../../lib/types";
import {
  GlassBadge,
  GlassButton,
  GlassModal,
  GlassSelect,
  GlassTextarea,
} from "../glass/primitives";
import { useToast } from "../glass/Toast";

export interface SmartIngestModalProps {
  open: boolean;
  tripId: string;
  days: Day[];
  defaultDayId: string | null;
  aiEnabled: boolean;
  onClose: () => void;
}

export function SmartIngestModal({
  open,
  tripId,
  days,
  defaultDayId,
  aiEnabled,
  onClose,
}: SmartIngestModalProps) {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const [text, setText] = useState("");
  const [selectedDayId, setSelectedDayId] = useState<string>(defaultDayId ?? "");
  const [preview, setPreview] = useState<IngestResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedDayId(defaultDayId ?? "");
      setErrorMsg(null);
    }
  }, [open, defaultDayId]);

  const previewMutation = useMutation({
    mutationFn: async () => {
      const trimmed = text.trim();
      if (!trimmed) throw new Error("Paste confirmation text, links, or places first");
      const { data, error } = await api.POST("/api/v1/trips/{tripId}/ingest", {
        params: { path: { tripId } },
        body: {
          text: trimmed,
          dayId: selectedDayId || null,
          autoCommit: false,
        },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to extract itinerary items"));
      }
      return data;
    },
    onSuccess: (data) => {
      setErrorMsg(null);
      setPreview(data);
    },
    onError: (err) => {
      setErrorMsg(extractApiError(err, "Preview extraction failed"));
    },
  });

  const commitMutation = useMutation({
    mutationFn: async () => {
      const trimmed = text.trim();
      if (!trimmed) throw new Error("Paste confirmation text, links, or places first");
      const { data, error } = await api.POST("/api/v1/trips/{tripId}/ingest", {
        params: { path: { tripId } },
        body: {
          text: trimmed,
          dayId: selectedDayId || null,
          autoCommit: true,
        },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to commit ingested items"));
      }
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["trip", tripId, "stops"] });
      queryClient.invalidateQueries({ queryKey: ["trip", tripId, "bookings"] });
      queryClient.invalidateQueries({ queryKey: ["trip", tripId] });
      queryClient.invalidateQueries({ queryKey: ["trips"] });

      const stopCount = data.createdStopIds.length;
      const bookingCount = data.createdBookingIds.length;
      pushToast(
        `Added ${stopCount} stop${stopCount === 1 ? "" : "s"} and ${bookingCount} booking${bookingCount === 1 ? "" : "s"}`,
        "success",
      );
      setText("");
      setPreview(null);
      setErrorMsg(null);
      onClose();
    },
    onError: (err) => {
      setErrorMsg(extractApiError(err, "Could not add items to trip"));
    },
  });

  const isBusy = previewMutation.isPending || commitMutation.isPending;

  function handleClose() {
    if (isBusy) return;
    setErrorMsg(null);
    onClose();
  }

  return (
    <GlassModal
      open={open}
      onClose={handleClose}
      title="Smart Ingest"
      subtitle={
        aiEnabled
          ? "AI-assisted extraction for confirmations, links, and place lists"
          : "Heuristic parser for confirmations, Google Maps links, and place lists"
      }
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <GlassBadge tone={aiEnabled ? "accent" : "neutral"}>
            <Sparkles className="h-3 w-3" />
            {aiEnabled ? "AI + Heuristic Ready" : "Heuristic Mode"}
          </GlassBadge>
          {preview ? (
            <GlassBadge tone={preview.source === "llm" ? "accent" : "success"}>
              Source: {preview.source}
            </GlassBadge>
          ) : null}
        </div>

        {errorMsg ? (
          <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
            {errorMsg}
          </div>
        ) : null}

        <div>
          <label htmlFor="ingest-text" className="mb-1.5 block text-xs font-medium">
            Source Text or Links
          </label>
          <GlassTextarea
            id="ingest-text"
            rows={6}
            maxLength={20000}
            placeholder="Paste a flight email, hotel confirmation, Google Maps link, or place list..."
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (preview) setPreview(null);
            }}
          />
        </div>

        <div>
          <label htmlFor="ingest-day" className="mb-1.5 block text-xs font-medium">
            Target Day
          </label>
          <GlassSelect
            id="ingest-day"
            value={selectedDayId}
            onChange={(e) => setSelectedDayId(e.target.value)}
          >
            <option value="">Unscheduled Inbox</option>
            {days.map((d) => (
              <option key={d.id} value={d.id}>
                Day {d.dayIndex + 1}
                {d.title ? ` - ${d.title}` : d.date ? ` (${formatDateShort(d.date)})` : ""}
              </option>
            ))}
          </GlassSelect>
        </div>

        {/* Preview Extracted Results */}
        {preview ? (
          <div className="space-y-3 rounded-2xl border border-white/15 bg-white/5 p-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--glass-text-muted)]">
                Extracted Preview ({preview.stops.length} stops, {preview.bookings.length} bookings)
              </h4>
              <GlassBadge tone="neutral">{preview.source}</GlassBadge>
            </div>

            {preview.stops.length === 0 && preview.bookings.length === 0 ? (
              <p className="text-xs text-[var(--glass-text-muted)]">
                No structured stops or bookings were detected. Try including place names, addresses,
                Google Maps URLs, or confirmation details.
              </p>
            ) : (
              <div className="space-y-3">
                {preview.stops.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-[11px] font-medium text-[var(--glass-text-subtle)]">Stops</p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {preview.stops.map((stop, idx) => {
                        const cat = stop.category ?? "other";
                        const meta = STOP_CATEGORY_META[cat];
                        return (
                          <div
                            key={`${stop.name}-${idx}`}
                            className="glass-card space-y-1 p-3 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold">
                                <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--glass-accent)]" />
                                <span className="truncate">{stop.name}</span>
                              </span>
                              <span
                                className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium"
                                style={{
                                  backgroundColor: `${meta.color}22`,
                                  color: meta.color,
                                }}
                              >
                                {meta.label}
                              </span>
                            </div>
                            {stop.address ? (
                              <p className="truncate text-[11px] text-[var(--glass-text-muted)]">
                                {stop.address}
                              </p>
                            ) : null}
                            {stop.notes ? (
                              <p className="line-clamp-2 text-[11px] text-[var(--glass-text-subtle)]">
                                {stop.notes}
                              </p>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                {preview.bookings.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-[11px] font-medium text-[var(--glass-text-subtle)]">
                      Bookings
                    </p>
                    <div className="space-y-2">
                      {preview.bookings.map((booking, idx) => {
                        const bType = booking.type ?? "other";
                        return (
                          <div
                            key={`${booking.title}-${idx}`}
                            className="glass-card space-y-1 p-3 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 font-semibold">
                                <Ticket className="h-3.5 w-3.5 text-[var(--glass-accent)]" />
                                {booking.title}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <GlassBadge tone="accent">{BOOKING_TYPE_LABELS[bType]}</GlassBadge>
                                {booking.priceCents !== null && booking.priceCents !== undefined ? (
                                  <GlassBadge tone="success">
                                    {formatMoney(booking.priceCents, booking.currency ?? "USD")}
                                  </GlassBadge>
                                ) : null}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[var(--glass-text-muted)]">
                              {booking.provider ? <span>{booking.provider}</span> : null}
                              {booking.confirmationCode ? (
                                <span className="font-mono">Ref: {booking.confirmationCode}</span>
                              ) : null}
                              {booking.startsAt ? (
                                <span>{formatDateTimeShort(booking.startsAt)}</span>
                              ) : null}
                              {booking.locationName ? <span>{booking.locationName}</span> : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <GlassButton variant="ghost" onClick={handleClose} disabled={isBusy}>
            Cancel
          </GlassButton>
          <GlassButton onClick={() => previewMutation.mutate()} disabled={isBusy || !text.trim()}>
            <Sparkles className="h-3.5 w-3.5" />
            {previewMutation.isPending ? "Extracting..." : "Preview Extract"}
          </GlassButton>
          <GlassButton
            variant="primary"
            onClick={() => commitMutation.mutate()}
            disabled={isBusy || !text.trim()}
          >
            <Check className="h-3.5 w-3.5" />
            {commitMutation.isPending ? "Adding..." : "Add to Trip"}
          </GlassButton>
        </div>
      </div>
    </GlassModal>
  );
}
