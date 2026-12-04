import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bed,
  Bookmark,
  Calendar,
  Car,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  Image as ImageIcon,
  MapPin,
  Paperclip,
  Pencil,
  Plane,
  Plus,
  Ticket,
  Train,
  Trash2,
  Upload,
  Utensils,
} from "lucide-react";
import { type ChangeEvent, type FormEvent, type ReactNode, useMemo, useState } from "react";
import { api, downloadAttachmentUrl, extractApiError, uploadTripAttachment } from "../../lib/api";
import {
  type Attachment,
  BOOKING_TYPE_LABELS,
  type Booking,
  type BookingType,
  type Day,
  formatDateShort,
  formatDateTimeShort,
  formatMoney,
  type Stop,
} from "../../lib/types";
import {
  EmptyState,
  GlassBadge,
  GlassButton,
  GlassInput,
  GlassModal,
  GlassSelect,
  GlassTextarea,
} from "../glass/primitives";
import { useToast } from "../glass/Toast";

export interface WalletTabProps {
  tripId: string;
  currency: string;
  days: Day[];
  stops: Stop[];
  canEdit: boolean;
  onSelectStop?: (stopId: string) => void;
}

const BOOKING_TYPES: BookingType[] = [
  "flight",
  "hotel",
  "train",
  "car",
  "restaurant",
  "ticket",
  "other",
];

function getBookingIcon(type: BookingType): ReactNode {
  switch (type) {
    case "flight":
      return <Plane className="h-4 w-4" />;
    case "hotel":
      return <Bed className="h-4 w-4" />;
    case "train":
      return <Train className="h-4 w-4" />;
    case "car":
      return <Car className="h-4 w-4" />;
    case "restaurant":
      return <Utensils className="h-4 w-4" />;
    case "ticket":
      return <Ticket className="h-4 w-4" />;
    default:
      return <Bookmark className="h-4 w-4" />;
  }
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDatetimeLocalValue(val: string): string | null {
  const trimmed = val.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return parsed.toISOString();
}

interface BookingFormState {
  title: string;
  type: BookingType;
  provider: string;
  confirmationCode: string;
  dayId: string;
  stopId: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
  locationName: string;
  priceAmount: string;
  currency: string;
  notes: string;
}

function emptyBookingForm(defaultCurrency: string): BookingFormState {
  return {
    title: "",
    type: "flight",
    provider: "",
    confirmationCode: "",
    dayId: "",
    stopId: "",
    startsAt: "",
    endsAt: "",
    timezone: "",
    locationName: "",
    priceAmount: "",
    currency: defaultCurrency,
    notes: "",
  };
}

export function WalletTab({
  tripId,
  currency,
  days,
  stops,
  canEdit,
  onSelectStop,
}: WalletTabProps) {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const [typeFilter, setTypeFilter] = useState<BookingType | "all">("all");
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingBooking, setEditingBooking] = useState<Booking | null>(null);
  const [form, setForm] = useState<BookingFormState>(() => emptyBookingForm(currency));
  const [formError, setFormError] = useState<string | null>(null);

  const [uploadEntityTarget, setUploadEntityTarget] = useState<string>(`trip:${tripId}`);

  const bookingsQuery = useQuery({
    queryKey: ["trip", tripId, "bookings"],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/trips/{tripId}/bookings", {
        params: { path: { tripId } },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to load bookings"));
      }
      return data.bookings;
    },
  });

  const attachmentsQuery = useQuery({
    queryKey: ["trip", tripId, "attachments"],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/trips/{tripId}/attachments", {
        params: { path: { tripId } },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to load attachments"));
      }
      return data.attachments;
    },
  });

  const saveBookingMutation = useMutation({
    mutationFn: async (payload: { bookingId?: string; form: BookingFormState }) => {
      const trimmedTitle = payload.form.title.trim();
      if (!trimmedTitle) {
        throw new Error("Booking title is required");
      }

      let priceCents: number | null = null;
      const priceText = payload.form.priceAmount.trim();
      if (priceText !== "") {
        const parsed = Number.parseFloat(priceText);
        if (!Number.isFinite(parsed) || parsed < 0) {
          throw new Error("Price must be a valid non-negative number");
        }
        priceCents = Math.round(parsed * 100);
      }

      const normalizedCurrency = payload.form.currency.trim().toUpperCase();
      if (normalizedCurrency && normalizedCurrency.length !== 3) {
        throw new Error("Currency must be a 3-letter code (e.g. USD)");
      }

      const body = {
        title: trimmedTitle,
        type: payload.form.type,
        provider: payload.form.provider.trim() || null,
        confirmationCode: payload.form.confirmationCode.trim() || null,
        dayId: payload.form.dayId || null,
        stopId: payload.form.stopId || null,
        startsAt: fromDatetimeLocalValue(payload.form.startsAt),
        endsAt: fromDatetimeLocalValue(payload.form.endsAt),
        timezone: payload.form.timezone.trim() || null,
        locationName: payload.form.locationName.trim() || null,
        priceCents,
        currency: normalizedCurrency || null,
        notes: payload.form.notes.trim() || null,
      };

      if (payload.bookingId) {
        const { data, error } = await api.PATCH("/api/v1/trips/{tripId}/bookings/{bookingId}", {
          params: { path: { tripId, bookingId: payload.bookingId } },
          body,
        });
        if (error || !data) {
          throw new Error(extractApiError(error, "Failed to update booking"));
        }
        return data.booking;
      }

      const { data, error } = await api.POST("/api/v1/trips/{tripId}/bookings", {
        params: { path: { tripId } },
        body,
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to create booking"));
      }
      return data.booking;
    },
    onSuccess: (_booking, vars) => {
      queryClient.invalidateQueries({ queryKey: ["trip", tripId, "bookings"] });
      queryClient.invalidateQueries({ queryKey: ["trip", tripId] });
      pushToast(vars.bookingId ? "Booking updated" : "Booking added", "success");
      setModalOpen(false);
      setEditingBooking(null);
      setFormError(null);
    },
    onError: (err) => {
      setFormError(extractApiError(err, "Could not save booking"));
    },
  });

  const deleteBookingMutation = useMutation({
    mutationFn: async (bookingId: string) => {
      const { error } = await api.DELETE("/api/v1/trips/{tripId}/bookings/{bookingId}", {
        params: { path: { tripId, bookingId } },
      });
      if (error) {
        throw new Error(extractApiError(error, "Failed to delete booking"));
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["trip", tripId, "bookings"] });
      queryClient.invalidateQueries({ queryKey: ["trip", tripId] });
      pushToast("Booking deleted", "info");
      setModalOpen(false);
      setEditingBooking(null);
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Failed to delete booking"), "error");
    },
  });

  const uploadAttachmentMutation = useMutation({
    mutationFn: async (input: { file: File; entityType: "trip" | "booking"; entityId: string }) => {
      return uploadTripAttachment({
        tripId,
        file: input.file,
        entityType: input.entityType,
        entityId: input.entityId,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["trip", tripId, "attachments"] });
      pushToast("Attachment uploaded", "success");
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Upload failed"), "error");
    },
  });

  const deleteAttachmentMutation = useMutation({
    mutationFn: async (attachmentId: string) => {
      const { error } = await api.DELETE("/api/v1/trips/{tripId}/attachments/{attachmentId}", {
        params: { path: { tripId, attachmentId } },
      });
      if (error) {
        throw new Error(extractApiError(error, "Failed to delete attachment"));
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["trip", tripId, "attachments"] });
      pushToast("Attachment removed", "info");
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Failed to delete attachment"), "error");
    },
  });

  const bookings = bookingsQuery.data ?? [];
  const attachments = attachmentsQuery.data ?? [];

  const dayMap = useMemo(() => {
    const map = new Map<string, Day>();
    for (const d of days) map.set(d.id, d);
    return map;
  }, [days]);

  const stopMap = useMemo(() => {
    const map = new Map<string, Stop>();
    for (const s of stops) map.set(s.id, s);
    return map;
  }, [stops]);

  const bookingMap = useMemo(() => {
    const map = new Map<string, Booking>();
    for (const b of bookings) map.set(b.id, b);
    return map;
  }, [bookings]);

  const countsByType = useMemo(() => {
    const counts: Record<BookingType, number> = {
      flight: 0,
      hotel: 0,
      train: 0,
      car: 0,
      restaurant: 0,
      ticket: 0,
      other: 0,
    };
    for (const b of bookings) {
      counts[b.type] = (counts[b.type] ?? 0) + 1;
    }
    return counts;
  }, [bookings]);

  const groupedBookings = useMemo(() => {
    const activeTypes = typeFilter === "all" ? BOOKING_TYPES : [typeFilter];
    return activeTypes
      .map((type) => ({
        type,
        items: bookings.filter((b) => b.type === type),
      }))
      .filter((g) => g.items.length > 0);
  }, [bookings, typeFilter]);

  function openCreateModal() {
    setEditingBooking(null);
    setForm(emptyBookingForm(currency));
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(booking: Booking) {
    setEditingBooking(booking);
    setForm({
      title: booking.title,
      type: booking.type,
      provider: booking.provider ?? "",
      confirmationCode: booking.confirmationCode ?? "",
      dayId: booking.dayId ?? "",
      stopId: booking.stopId ?? "",
      startsAt: toDatetimeLocalValue(booking.startsAt),
      endsAt: toDatetimeLocalValue(booking.endsAt),
      timezone: booking.timezone ?? "",
      locationName: booking.locationName ?? "",
      priceAmount:
        booking.priceCents !== null && booking.priceCents !== undefined
          ? (booking.priceCents / 100).toFixed(2)
          : "",
      currency: booking.currency ?? currency,
      notes: booking.notes ?? "",
    });
    setFormError(null);
    setModalOpen(true);
  }

  function toggleReveal(bookingId: string) {
    setRevealedIds((prev) => ({ ...prev, [bookingId]: !prev[bookingId] }));
  }

  async function copyConfirmationCode(bookingId: string, code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(bookingId);
      pushToast("Confirmation code copied", "success");
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === bookingId ? null : cur));
      }, 2000);
    } catch {
      pushToast("Could not copy to clipboard", "error");
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const [kind, id] = uploadEntityTarget.split(":");
    const entityType = kind === "booking" ? "booking" : "trip";
    const entityId = id || tripId;
    uploadAttachmentMutation.mutate({ file, entityType, entityId });
    e.target.value = "";
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    saveBookingMutation.mutate({
      bookingId: editingBooking?.id,
      form,
    });
  }

  function renderAttachmentTargetLabel(att: Attachment): string {
    if (att.entityType === "booking") {
      const b = bookingMap.get(att.entityId);
      return b ? `Booking: ${b.title}` : "Booking";
    }
    if (att.entityType === "stop") {
      const s = stopMap.get(att.entityId);
      return s ? `Stop: ${s.name}` : "Stop";
    }
    if (att.entityType === "expense") return "Expense";
    return "Trip";
  }

  return (
    <div className="space-y-5">
      {/* Header & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold tracking-tight">Bookings Wallet</h3>
          <p className="text-xs text-[var(--glass-text-muted)]">
            Encrypted confirmation codes, tickets, and travel documents
          </p>
        </div>
        {canEdit ? (
          <GlassButton size="sm" variant="primary" onClick={openCreateModal}>
            <Plus className="h-3.5 w-3.5" />
            Add Booking
          </GlassButton>
        ) : null}
      </div>

      {/* Type filter pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setTypeFilter("all")}
          className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
            typeFilter === "all"
              ? "border-[var(--glass-accent)] bg-[var(--glass-bg-active)] text-[var(--glass-text)]"
              : "border-white/15 bg-white/5 text-[var(--glass-text-muted)] hover:bg-white/10"
          }`}
        >
          All ({bookings.length})
        </button>
        {BOOKING_TYPES.map((t) => {
          const count = countsByType[t] ?? 0;
          if (count === 0 && typeFilter !== t) return null;
          return (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                typeFilter === t
                  ? "border-[var(--glass-accent)] bg-[var(--glass-bg-active)] text-[var(--glass-text)]"
                  : "border-white/15 bg-white/5 text-[var(--glass-text-muted)] hover:bg-white/10"
              }`}
            >
              {getBookingIcon(t)}
              {BOOKING_TYPE_LABELS[t]} ({count})
            </button>
          );
        })}
      </div>

      {/* Bookings List */}
      {bookingsQuery.isLoading ? (
        <div className="glass-card p-6 text-center text-xs text-[var(--glass-text-muted)]">
          Loading bookings...
        </div>
      ) : bookingsQuery.isError ? (
        <div className="glass-card border-rose-400/30 p-4 text-xs text-rose-300">
          {extractApiError(bookingsQuery.error, "Could not load bookings")}
        </div>
      ) : groupedBookings.length === 0 ? (
        <EmptyState
          icon={<Ticket className="h-5 w-5" />}
          title={
            typeFilter === "all"
              ? "No bookings yet"
              : `No ${BOOKING_TYPE_LABELS[typeFilter]} bookings`
          }
          description="Keep flights, hotel confirmations, train tickets, and reservations together in one encrypted wallet."
          action={
            canEdit ? (
              <GlassButton size="sm" variant="primary" onClick={openCreateModal}>
                <Plus className="h-3.5 w-3.5" />
                Add Booking
              </GlassButton>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {groupedBookings.map((group) => (
            <section key={group.type} className="space-y-2.5">
              <div className="flex items-center gap-2 px-1 text-xs font-semibold uppercase tracking-wider text-[var(--glass-text-subtle)]">
                {getBookingIcon(group.type)}
                <span>{BOOKING_TYPE_LABELS[group.type]}</span>
                <span>({group.items.length})</span>
              </div>

              <div className="space-y-2.5">
                {group.items.map((booking) => {
                  const revealed = Boolean(revealedIds[booking.id]);
                  const linkedDay = booking.dayId ? dayMap.get(booking.dayId) : undefined;
                  const linkedStop = booking.stopId ? stopMap.get(booking.stopId) : undefined;
                  const displayCurrency = booking.currency || currency;

                  return (
                    <div key={booking.id} className="glass-card p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="flex h-7 w-7 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-[var(--glass-accent)]">
                              {getBookingIcon(booking.type)}
                            </span>
                            <h4 className="truncate text-sm font-semibold">{booking.title}</h4>
                            {booking.provider ? (
                              <GlassBadge tone="neutral">{booking.provider}</GlassBadge>
                            ) : null}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--glass-text-muted)]">
                            {booking.startsAt ? (
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="h-3.5 w-3.5 text-[var(--glass-text-subtle)]" />
                                {formatDateTimeShort(booking.startsAt)}
                                {booking.endsAt ? ` - ${formatDateTimeShort(booking.endsAt)}` : ""}
                                {booking.timezone ? ` (${booking.timezone})` : ""}
                              </span>
                            ) : null}
                            {booking.locationName ? (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3.5 w-3.5 text-[var(--glass-text-subtle)]" />
                                {booking.locationName}
                              </span>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {booking.priceCents !== null ? (
                            <span className="rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                              {formatMoney(booking.priceCents, displayCurrency)}
                            </span>
                          ) : null}
                          {canEdit ? (
                            <GlassButton
                              size="sm"
                              variant="ghost"
                              onClick={() => openEditModal(booking)}
                              aria-label={`Edit ${booking.title}`}
                              title="Edit booking"
                              className="h-8 w-8 rounded-full p-0"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </GlassButton>
                          ) : null}
                        </div>
                      </div>

                      {/* Confirmation code bar */}
                      {booking.confirmationCode ? (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-white/12 bg-black/20 px-3 py-2">
                          <div className="min-w-0">
                            <span className="block text-[10px] font-medium uppercase tracking-wider text-[var(--glass-text-subtle)]">
                              Confirmation Code
                            </span>
                            <code className="font-mono text-xs tracking-wider text-[var(--glass-text)]">
                              {revealed
                                ? booking.confirmationCode
                                : "*".repeat(
                                    Math.min(12, Math.max(6, booking.confirmationCode.length)),
                                  )}
                            </code>
                          </div>
                          <div className="flex items-center gap-1">
                            <GlassButton
                              size="sm"
                              variant="ghost"
                              onClick={() => toggleReveal(booking.id)}
                              aria-label={
                                revealed ? "Hide confirmation code" : "Reveal confirmation code"
                              }
                              title={revealed ? "Hide code" : "Reveal code"}
                              className="h-7 px-2 text-xs"
                            >
                              {revealed ? (
                                <>
                                  <EyeOff className="h-3.5 w-3.5" />
                                  Hide
                                </>
                              ) : (
                                <>
                                  <Eye className="h-3.5 w-3.5" />
                                  Reveal
                                </>
                              )}
                            </GlassButton>
                            <GlassButton
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                copyConfirmationCode(booking.id, booking.confirmationCode ?? "")
                              }
                              aria-label="Copy confirmation code"
                              title="Copy code"
                              className="h-7 px-2 text-xs"
                            >
                              {copiedId === booking.id ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  Copy
                                </>
                              )}
                            </GlassButton>
                          </div>
                        </div>
                      ) : null}

                      {/* Linked day / stop + notes */}
                      {linkedDay || linkedStop || booking.notes ? (
                        <div className="space-y-2">
                          {linkedDay || linkedStop ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {linkedDay ? (
                                <GlassBadge tone="accent">
                                  Day {linkedDay.dayIndex + 1}
                                  {linkedDay.title
                                    ? ` - ${linkedDay.title}`
                                    : linkedDay.date
                                      ? ` (${formatDateShort(linkedDay.date)})`
                                      : ""}
                                </GlassBadge>
                              ) : null}
                              {linkedStop ? (
                                <button
                                  type="button"
                                  onClick={() => onSelectStop?.(linkedStop.id)}
                                  className="inline-flex items-center gap-1 rounded-full border border-sky-400/35 bg-sky-400/15 px-2.5 py-0.5 text-[11px] font-medium text-sky-300 transition hover:bg-sky-400/25"
                                >
                                  <MapPin className="h-3 w-3" />
                                  {linkedStop.name}
                                </button>
                              ) : null}
                            </div>
                          ) : null}
                          {booking.notes ? (
                            <p className="whitespace-pre-wrap text-xs leading-relaxed text-[var(--glass-text-muted)]">
                              {booking.notes}
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Attachments Gallery / List */}
      <section className="space-y-3 border-t border-white/12 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Paperclip className="h-4 w-4 text-[var(--glass-accent)]" />
            <h4 className="text-sm font-semibold">Documents & Attachments</h4>
            <GlassBadge tone="neutral">{attachments.length}</GlassBadge>
          </div>

          {canEdit ? (
            <div className="flex flex-wrap items-center gap-2">
              {bookings.length > 0 ? (
                <GlassSelect
                  aria-label="Attachment target"
                  value={uploadEntityTarget}
                  onChange={(e) => setUploadEntityTarget(e.target.value)}
                  className="w-auto max-w-[190px] py-1.5 text-xs"
                >
                  <option value={`trip:${tripId}`}>Attach to Trip</option>
                  {bookings.map((b) => (
                    <option key={b.id} value={`booking:${b.id}`}>
                      {b.title}
                    </option>
                  ))}
                </GlassSelect>
              ) : null}
              <label className="glass-button px-3 py-1.5 text-xs">
                <Upload className="h-3.5 w-3.5" />
                <span>{uploadAttachmentMutation.isPending ? "Uploading..." : "Upload File"}</span>
                <input
                  type="file"
                  className="sr-only"
                  disabled={uploadAttachmentMutation.isPending}
                  onChange={handleFileChange}
                />
              </label>
            </div>
          ) : null}
        </div>

        {attachmentsQuery.isLoading ? (
          <div className="glass-card p-4 text-center text-xs text-[var(--glass-text-muted)]">
            Loading attachments...
          </div>
        ) : attachments.length === 0 ? (
          <div className="glass-card px-4 py-5 text-center text-xs text-[var(--glass-text-muted)]">
            No boarding passes, receipts, or PDFs uploaded yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2">
            {attachments.map((att) => {
              const isImage = att.mimeType.startsWith("image/");
              const url = downloadAttachmentUrl(tripId, att.id);
              return (
                <div
                  key={att.id}
                  className="glass-card flex items-center justify-between gap-3 px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-[var(--glass-accent)]">
                      {isImage ? (
                        <ImageIcon className="h-4 w-4" />
                      ) : (
                        <FileText className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium">{att.filename}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--glass-text-subtle)]">
                        <span>{formatFileSize(att.sizeBytes)}</span>
                        <span>-</span>
                        <span>{renderAttachmentTargetLabel(att)}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <a
                      href={url}
                      download={att.filename}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Download ${att.filename}`}
                      title="Download"
                      className="glass-button h-8 w-8 rounded-full border-transparent bg-transparent p-0 hover:bg-white/10"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </a>
                    {canEdit ? (
                      <GlassButton
                        size="sm"
                        variant="ghost"
                        onClick={() => deleteAttachmentMutation.mutate(att.id)}
                        disabled={deleteAttachmentMutation.isPending}
                        aria-label={`Delete ${att.filename}`}
                        title="Delete attachment"
                        className="h-8 w-8 rounded-full p-0 text-rose-300 hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </GlassButton>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Create / Edit Booking Modal */}
      <GlassModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingBooking(null);
        }}
        title={editingBooking ? "Edit Booking" : "Add Booking"}
        subtitle="Confirmation codes are stored encrypted at rest."
      >
        <form onSubmit={handleFormSubmit} className="space-y-4">
          {formError ? (
            <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
              {formError}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="booking-title" className="mb-1 block text-xs font-medium">
                Title
              </label>
              <GlassInput
                id="booking-title"
                required
                placeholder="e.g. ANA NH109 JFK to HND"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              />
            </div>

            <div>
              <label htmlFor="booking-type" className="mb-1 block text-xs font-medium">
                Type
              </label>
              <GlassSelect
                id="booking-type"
                value={form.type}
                onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as BookingType }))}
              >
                {BOOKING_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {BOOKING_TYPE_LABELS[t]}
                  </option>
                ))}
              </GlassSelect>
            </div>

            <div>
              <label htmlFor="booking-provider" className="mb-1 block text-xs font-medium">
                Provider
              </label>
              <GlassInput
                id="booking-provider"
                placeholder="Airline, hotel, or operator"
                value={form.provider}
                onChange={(e) => setForm((f) => ({ ...f, provider: e.target.value }))}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="booking-code" className="mb-1 block text-xs font-medium">
                Confirmation Code / Reference
              </label>
              <GlassInput
                id="booking-code"
                placeholder="e.g. X7K92P"
                value={form.confirmationCode}
                onChange={(e) => setForm((f) => ({ ...f, confirmationCode: e.target.value }))}
              />
            </div>

            <div>
              <label htmlFor="booking-starts" className="mb-1 block text-xs font-medium">
                Starts At
              </label>
              <GlassInput
                id="booking-starts"
                type="datetime-local"
                value={form.startsAt}
                onChange={(e) => setForm((f) => ({ ...f, startsAt: e.target.value }))}
              />
            </div>

            <div>
              <label htmlFor="booking-ends" className="mb-1 block text-xs font-medium">
                Ends At
              </label>
              <GlassInput
                id="booking-ends"
                type="datetime-local"
                value={form.endsAt}
                onChange={(e) => setForm((f) => ({ ...f, endsAt: e.target.value }))}
              />
            </div>

            <div>
              <label htmlFor="booking-location" className="mb-1 block text-xs font-medium">
                Location
              </label>
              <GlassInput
                id="booking-location"
                placeholder="Terminal, address, or station"
                value={form.locationName}
                onChange={(e) => setForm((f) => ({ ...f, locationName: e.target.value }))}
              />
            </div>

            <div>
              <label htmlFor="booking-timezone" className="mb-1 block text-xs font-medium">
                Timezone
              </label>
              <GlassInput
                id="booking-timezone"
                placeholder="e.g. Asia/Tokyo"
                value={form.timezone}
                onChange={(e) => setForm((f) => ({ ...f, timezone: e.target.value }))}
              />
            </div>

            <div>
              <label htmlFor="booking-price" className="mb-1 block text-xs font-medium">
                Price
              </label>
              <GlassInput
                id="booking-price"
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={form.priceAmount}
                onChange={(e) => setForm((f) => ({ ...f, priceAmount: e.target.value }))}
              />
            </div>

            <div>
              <label htmlFor="booking-currency" className="mb-1 block text-xs font-medium">
                Currency
              </label>
              <GlassInput
                id="booking-currency"
                maxLength={3}
                placeholder={currency}
                value={form.currency}
                onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value.toUpperCase() }))}
              />
            </div>

            <div>
              <label htmlFor="booking-day" className="mb-1 block text-xs font-medium">
                Linked Day
              </label>
              <GlassSelect
                id="booking-day"
                value={form.dayId}
                onChange={(e) => setForm((f) => ({ ...f, dayId: e.target.value }))}
              >
                <option value="">None</option>
                {days.map((d) => (
                  <option key={d.id} value={d.id}>
                    Day {d.dayIndex + 1}
                    {d.title ? ` - ${d.title}` : d.date ? ` (${formatDateShort(d.date)})` : ""}
                  </option>
                ))}
              </GlassSelect>
            </div>

            <div>
              <label htmlFor="booking-stop" className="mb-1 block text-xs font-medium">
                Linked Stop
              </label>
              <GlassSelect
                id="booking-stop"
                value={form.stopId}
                onChange={(e) => setForm((f) => ({ ...f, stopId: e.target.value }))}
              >
                <option value="">None</option>
                {stops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </GlassSelect>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="booking-notes" className="mb-1 block text-xs font-medium">
                Notes
              </label>
              <GlassTextarea
                id="booking-notes"
                rows={3}
                placeholder="Seat numbers, check-in instructions, baggage allowance..."
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            {editingBooking ? (
              <GlassButton
                variant="danger"
                size="sm"
                onClick={() => deleteBookingMutation.mutate(editingBooking.id)}
                disabled={deleteBookingMutation.isPending || saveBookingMutation.isPending}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </GlassButton>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <GlassButton
                variant="ghost"
                onClick={() => setModalOpen(false)}
                disabled={saveBookingMutation.isPending}
              >
                Cancel
              </GlassButton>
              <GlassButton type="submit" variant="primary" disabled={saveBookingMutation.isPending}>
                {saveBookingMutation.isPending
                  ? "Saving..."
                  : editingBooking
                    ? "Save Changes"
                    : "Create Booking"}
              </GlassButton>
            </div>
          </div>
        </form>
      </GlassModal>
    </div>
  );
}
