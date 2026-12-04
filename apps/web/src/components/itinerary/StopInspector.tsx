import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Download, ExternalLink, Loader2, Paperclip, Trash2, Upload, X } from "lucide-react";
import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from "react";
import { api, downloadAttachmentUrl, extractApiError, uploadTripAttachment } from "../../lib/api";
import {
  type Day,
  STOP_CATEGORY_META,
  type Stop,
  type StopCategory,
  type TransportMode,
} from "../../lib/types";
import {
  GlassBadge,
  GlassButton,
  GlassInput,
  GlassPanel,
  GlassSelect,
  GlassTextarea,
} from "../glass/primitives";
import { useToast } from "../glass/Toast";

export interface StopInspectorProps {
  tripId: string;
  stop: Stop;
  days: Day[];
  currency: string;
  canEdit: boolean;
  onClose: () => void;
  onDeleted: () => void;
}

const STOP_CATEGORIES = Object.keys(STOP_CATEGORY_META) as StopCategory[];
const TRANSPORT_MODES: Array<{ value: TransportMode; label: string }> = [
  { value: "walk", label: "Walk" },
  { value: "drive", label: "Drive" },
  { value: "transit", label: "Transit" },
  { value: "bike", label: "Bike" },
  { value: "flight", label: "Flight" },
  { value: "none", label: "None" },
];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function StopInspector({
  tripId,
  stop,
  days,
  currency,
  canEdit,
  onClose,
  onDeleted,
}: StopInspectorProps) {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState(stop.name);
  const [category, setCategory] = useState<StopCategory>(stop.category);
  const [dayId, setDayId] = useState<string>(stop.dayId ?? "");
  const [startTime, setStartTime] = useState(stop.startTime ?? "");
  const [durationMinutes, setDurationMinutes] = useState(
    stop.durationMinutes !== null ? String(stop.durationMinutes) : "",
  );
  const [costAmount, setCostAmount] = useState(
    stop.estimatedCostCents !== null ? (stop.estimatedCostCents / 100).toFixed(2) : "",
  );
  const [stopCurrency, setStopCurrency] = useState(stop.currency ?? currency);
  const [transportModeToNext, setTransportModeToNext] = useState<TransportMode>(
    stop.transportModeToNext,
  );
  const [address, setAddress] = useState(stop.address ?? "");
  const [url, setUrl] = useState(stop.url ?? "");
  const [phone, setPhone] = useState(stop.phone ?? "");
  const [notes, setNotes] = useState(stop.notes ?? "");
  const [visited, setVisited] = useState(stop.visited);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setName(stop.name);
    setCategory(stop.category);
    setDayId(stop.dayId ?? "");
    setStartTime(stop.startTime ?? "");
    setDurationMinutes(stop.durationMinutes !== null ? String(stop.durationMinutes) : "");
    setCostAmount(
      stop.estimatedCostCents !== null ? (stop.estimatedCostCents / 100).toFixed(2) : "",
    );
    setStopCurrency(stop.currency ?? currency);
    setTransportModeToNext(stop.transportModeToNext);
    setAddress(stop.address ?? "");
    setUrl(stop.url ?? "");
    setPhone(stop.phone ?? "");
    setNotes(stop.notes ?? "");
    setVisited(stop.visited);
    setConfirmDelete(false);
  }, [stop, currency]);

  const attachmentsQuery = useQuery({
    queryKey: ["trip", tripId, "attachments", "stop", stop.id],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/trips/{tripId}/attachments", {
        params: {
          path: { tripId },
          query: { entityType: "stop", entityId: stop.id },
        },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to load attachments"));
      }
      return data.attachments;
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const parsedDuration = durationMinutes.trim() ? Number.parseInt(durationMinutes, 10) : null;
      const parsedCost = costAmount.trim() ? Number.parseFloat(costAmount) : null;
      const estimatedCostCents =
        parsedCost !== null && Number.isFinite(parsedCost) && parsedCost >= 0
          ? Math.round(parsedCost * 100)
          : null;
      const normalizedCurrency = stopCurrency.trim().toUpperCase();

      const { data, error } = await api.PATCH("/api/v1/trips/{tripId}/stops/{stopId}", {
        params: { path: { tripId, stopId: stop.id } },
        body: {
          name: name.trim(),
          category,
          dayId: dayId || null,
          startTime: startTime.trim() || null,
          durationMinutes:
            parsedDuration !== null && Number.isFinite(parsedDuration) && parsedDuration >= 0
              ? parsedDuration
              : null,
          estimatedCostCents,
          currency: normalizedCurrency.length === 3 ? normalizedCurrency : null,
          transportModeToNext,
          address: address.trim() || null,
          url: url.trim() || null,
          phone: phone.trim() || null,
          notes: notes.trim() || null,
          visited,
        },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Could not save stop"));
      }
      return data.stop;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId, "stops"] });
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId, "detail"] });
      void queryClient.invalidateQueries({ queryKey: ["trips"] });
      pushToast("Stop saved", "success");
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Could not save stop"), "error");
    },
  });

  const deleteStopMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await api.DELETE("/api/v1/trips/{tripId}/stops/{stopId}", {
        params: { path: { tripId, stopId: stop.id } },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Could not delete stop"));
      }
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId, "stops"] });
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId, "detail"] });
      void queryClient.invalidateQueries({ queryKey: ["trips"] });
      pushToast(`Deleted "${stop.name}"`, "info");
      onDeleted();
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Could not delete stop"), "error");
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      return uploadTripAttachment({
        tripId,
        file,
        entityType: "stop",
        entityId: stop.id,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["trip", tripId, "attachments", "stop", stop.id],
      });
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId, "attachments"] });
      pushToast("Attachment uploaded", "success");
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Upload failed"), "error");
    },
  });

  const deleteAttachmentMutation = useMutation({
    mutationFn: async (attachmentId: string) => {
      const { data, error } = await api.DELETE(
        "/api/v1/trips/{tripId}/attachments/{attachmentId}",
        {
          params: { path: { tripId, attachmentId } },
        },
      );
      if (error || !data) {
        throw new Error(extractApiError(error, "Could not remove attachment"));
      }
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["trip", tripId, "attachments", "stop", stop.id],
      });
      void queryClient.invalidateQueries({ queryKey: ["trip", tripId, "attachments"] });
      pushToast("Attachment removed", "info");
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Could not remove attachment"), "error");
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    if (!name.trim()) {
      pushToast("Stop name cannot be empty", "error");
      return;
    }
    saveMutation.mutate();
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    uploadMutation.mutate(file);
  };

  const catMeta = STOP_CATEGORY_META[stop.category] ?? STOP_CATEGORY_META.other;
  const sortedDays = [...days].sort((a, b) => a.dayIndex - b.dayIndex);

  return (
    <GlassPanel className="flex max-h-full w-full flex-col overflow-hidden sm:w-[360px]">
      <div className="flex items-start justify-between gap-3 border-b border-white/12 px-4 py-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <GlassBadge tone="accent">{catMeta.label}</GlassBadge>
            {stop.lat !== null && stop.lng !== null ? (
              <span className="text-[10px] text-[var(--glass-text-subtle)] tabular-nums">
                {stop.lat.toFixed(4)}, {stop.lng.toFixed(4)}
              </span>
            ) : null}
          </div>
          <h2 className="mt-1 truncate text-base font-semibold">{stop.name}</h2>
        </div>

        <GlassButton
          size="sm"
          variant="ghost"
          onClick={onClose}
          aria-label="Close stop inspector"
          className="h-8 w-8 shrink-0 rounded-full p-0"
        >
          <X className="h-4 w-4" />
        </GlassButton>
      </div>

      <div className="glass-scroll flex-1 space-y-4 overflow-y-auto px-4 py-4">
        <form id="stop-inspector-form" onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label htmlFor="stop-name" className="mb-1 block text-xs font-medium">
              Name
            </label>
            <GlassInput
              id="stop-name"
              value={name}
              disabled={!canEdit}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="stop-category" className="mb-1 block text-xs font-medium">
                Category
              </label>
              <GlassSelect
                id="stop-category"
                value={category}
                disabled={!canEdit}
                onChange={(e) => setCategory(e.target.value as StopCategory)}
              >
                {STOP_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {STOP_CATEGORY_META[cat].label}
                  </option>
                ))}
              </GlassSelect>
            </div>

            <div>
              <label htmlFor="stop-day" className="mb-1 block text-xs font-medium">
                Day / Bucket
              </label>
              <GlassSelect
                id="stop-day"
                value={dayId}
                disabled={!canEdit}
                onChange={(e) => setDayId(e.target.value)}
              >
                <option value="">Unscheduled Inbox</option>
                {sortedDays.map((d) => (
                  <option key={d.id} value={d.id}>
                    Day {d.dayIndex + 1}
                    {d.title ? ` - ${d.title}` : ""}
                  </option>
                ))}
              </GlassSelect>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="stop-start-time" className="mb-1 block text-xs font-medium">
                Start Time
              </label>
              <GlassInput
                id="stop-start-time"
                type="time"
                value={startTime}
                disabled={!canEdit}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="stop-duration" className="mb-1 block text-xs font-medium">
                Duration (min)
              </label>
              <GlassInput
                id="stop-duration"
                type="number"
                min="0"
                max="10080"
                value={durationMinutes}
                disabled={!canEdit}
                onChange={(e) => setDurationMinutes(e.target.value)}
                placeholder="60"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="col-span-2">
              <label htmlFor="stop-cost" className="mb-1 block text-xs font-medium">
                Estimated Cost
              </label>
              <GlassInput
                id="stop-cost"
                type="number"
                min="0"
                step="0.01"
                value={costAmount}
                disabled={!canEdit}
                onChange={(e) => setCostAmount(e.target.value)}
                placeholder="0.00"
              />
            </div>

            <div>
              <label htmlFor="stop-currency" className="mb-1 block text-xs font-medium">
                Currency
              </label>
              <GlassInput
                id="stop-currency"
                value={stopCurrency}
                maxLength={3}
                disabled={!canEdit}
                onChange={(e) => setStopCurrency(e.target.value.toUpperCase())}
                placeholder={currency}
              />
            </div>
          </div>

          <div>
            <label htmlFor="stop-transport" className="mb-1 block text-xs font-medium">
              Transport to Next Stop
            </label>
            <GlassSelect
              id="stop-transport"
              value={transportModeToNext}
              disabled={!canEdit}
              onChange={(e) => setTransportModeToNext(e.target.value as TransportMode)}
            >
              {TRANSPORT_MODES.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </GlassSelect>
          </div>

          <div>
            <label htmlFor="stop-address" className="mb-1 block text-xs font-medium">
              Address
            </label>
            <GlassInput
              id="stop-address"
              value={address}
              disabled={!canEdit}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Street, neighborhood, city"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="stop-url" className="mb-1 block text-xs font-medium">
                Website URL
              </label>
              <div className="flex items-center gap-1">
                <GlassInput
                  id="stop-url"
                  type="url"
                  value={url}
                  disabled={!canEdit}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://..."
                />
                {url ? (
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Open stop website"
                    className="rounded-xl border border-white/15 bg-white/8 p-2 text-[var(--glass-text-muted)] hover:text-[var(--glass-text)]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : null}
              </div>
            </div>

            <div>
              <label htmlFor="stop-phone" className="mb-1 block text-xs font-medium">
                Phone
              </label>
              <GlassInput
                id="stop-phone"
                value={phone}
                disabled={!canEdit}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+351 ..."
              />
            </div>
          </div>

          <div>
            <label htmlFor="stop-notes" className="mb-1 block text-xs font-medium">
              Notes
            </label>
            <GlassTextarea
              id="stop-notes"
              rows={3}
              value={notes}
              disabled={!canEdit}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Opening hours, reservation details, tips..."
            />
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-white/12 bg-white/5 px-3 py-2">
            <span className="text-xs font-medium">Visited</span>
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => setVisited((v) => !v)}
              aria-pressed={visited}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                visited
                  ? "bg-emerald-400/20 text-emerald-300 ring-1 ring-emerald-400/40"
                  : "bg-white/8 text-[var(--glass-text-muted)]"
              }`}
            >
              <Check className="h-3.5 w-3.5" />
              {visited ? "Visited" : "Not yet"}
            </button>
          </div>
        </form>

        {/* Attachments Section */}
        <div className="border-t border-white/12 pt-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <Paperclip className="h-3.5 w-3.5 text-[var(--glass-accent)]" />
              <span>Attachments</span>
            </div>
            {canEdit ? (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={handleFileChange}
                />
                <GlassButton
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadMutation.isPending}
                >
                  {uploadMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  Upload
                </GlassButton>
              </>
            ) : null}
          </div>

          <div className="mt-2.5 space-y-1.5">
            {attachmentsQuery.isLoading ? (
              <p className="text-xs text-[var(--glass-text-muted)]">Loading files...</p>
            ) : (attachmentsQuery.data ?? []).length === 0 ? (
              <p className="text-xs text-[var(--glass-text-subtle)]">
                No tickets, photos, or documents attached.
              </p>
            ) : (
              (attachmentsQuery.data ?? []).map((att) => (
                <div
                  key={att.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/12 bg-white/5 px-2.5 py-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{att.filename}</p>
                    <p className="text-[10px] text-[var(--glass-text-subtle)]">
                      {formatFileSize(att.sizeBytes)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <a
                      href={downloadAttachmentUrl(tripId, att.id)}
                      download={att.filename}
                      aria-label={`Download ${att.filename}`}
                      title="Download"
                      className="rounded-full p-1.5 text-[var(--glass-text-muted)] hover:bg-white/10 hover:text-[var(--glass-text)]"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </a>
                    {canEdit ? (
                      <button
                        type="button"
                        onClick={() => deleteAttachmentMutation.mutate(att.id)}
                        disabled={deleteAttachmentMutation.isPending}
                        aria-label={`Delete ${att.filename}`}
                        title="Delete attachment"
                        className="rounded-full p-1.5 text-rose-300 hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {canEdit ? (
        <div className="border-t border-white/12 px-4 py-3">
          {confirmDelete ? (
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-rose-200">Delete this stop?</span>
              <div className="flex items-center gap-1.5">
                <GlassButton size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
                  Cancel
                </GlassButton>
                <GlassButton
                  size="sm"
                  variant="danger"
                  disabled={deleteStopMutation.isPending}
                  onClick={() => deleteStopMutation.mutate()}
                >
                  {deleteStopMutation.isPending ? "Deleting..." : "Confirm Delete"}
                </GlassButton>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <GlassButton
                size="sm"
                variant="danger"
                onClick={() => setConfirmDelete(true)}
                aria-label="Delete stop"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </GlassButton>
              <GlassButton
                size="sm"
                type="submit"
                form="stop-inspector-form"
                variant="primary"
                disabled={saveMutation.isPending}
              >
                {saveMutation.isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save Changes"
                )}
              </GlassButton>
            </div>
          )}
        </div>
      ) : null}
    </GlassPanel>
  );
}
