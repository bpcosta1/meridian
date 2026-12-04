import {
  Archive,
  ArchiveRestore,
  ChevronDown,
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Compass,
  Copy,
  Download,
  Inbox,
  Moon,
  Plus,
  Search,
  Share2,
  Sparkles,
  Sun,
  User,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { exportTripUrl } from "../../lib/api";
import type { RealtimePresenceUser } from "../../lib/realtime";
import { useTheme } from "../../lib/theme";
import {
  type Day,
  formatDateShort,
  getDayColor,
  type TripDetail,
  type TripListItem,
  type WeatherDay,
} from "../../lib/types";
import { GlassButton, GlassInput, GlassPanel, GlassPill } from "../glass/primitives";

export interface TopBarProps {
  trips: TripListItem[];
  activeTrip: TripDetail | null;
  days: Day[];
  inboxCount: number;
  activeDayId: string | null | "all";
  weather: WeatherDay | null;
  presence: RealtimePresenceUser[];
  wsConnected: boolean;
  canEdit: boolean;
  isOwner: boolean;
  onSelectTrip: (tripId: string) => void;
  onSelectDay: (dayId: string | null | "all") => void;
  onAddDay: () => void;
  onOpenCreateTrip: () => void;
  onOpenIngest: () => void;
  onOpenShare: () => void;
  onOpenAccount: () => void;
  onDuplicateTrip: () => void;
  onToggleArchiveTrip: () => void;
}

function WeatherIcon({ code }: { code: number | null }) {
  if (code === null) return <Cloud className="h-3.5 w-3.5 text-sky-300" />;
  if (code <= 1) return <Sun className="h-3.5 w-3.5 text-amber-300" />;
  if (code <= 3 || (code >= 45 && code <= 48)) {
    return <Cloud className="h-3.5 w-3.5 text-slate-300" />;
  }
  if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) {
    return <CloudSnow className="h-3.5 w-3.5 text-sky-200" />;
  }
  if (code >= 95) return <CloudLightning className="h-3.5 w-3.5 text-amber-400" />;
  return <CloudRain className="h-3.5 w-3.5 text-sky-400" />;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || "TR";
}

export function TopBar({
  trips,
  activeTrip,
  days,
  inboxCount,
  activeDayId,
  weather,
  presence,
  wsConnected,
  canEdit,
  isOwner,
  onSelectTrip,
  onSelectDay,
  onAddDay,
  onOpenCreateTrip,
  onOpenIngest,
  onOpenShare,
  onOpenAccount,
  onDuplicateTrip,
  onToggleArchiveTrip,
}: TopBarProps) {
  const { theme, toggleTheme } = useTheme();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [tripSearch, setTripSearch] = useState("");
  const [tripFilter, setTripFilter] = useState<"active" | "archived">("active");
  const switcherRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!switcherOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setSwitcherOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSwitcherOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [switcherOpen]);

  const sortedDays = useMemo(() => [...days].sort((a, b) => a.dayIndex - b.dayIndex), [days]);

  const filteredTrips = useMemo(() => {
    const query = tripSearch.trim().toLowerCase();
    return trips.filter((t) => {
      const isArchived = t.archivedAt !== null;
      if (tripFilter === "active" && isArchived) return false;
      if (tripFilter === "archived" && !isArchived) return false;
      if (!query) return true;
      return (
        t.title.toLowerCase().includes(query) || (t.destination ?? "").toLowerCase().includes(query)
      );
    });
  }, [trips, tripSearch, tripFilter]);

  const activeTripRecord = activeTrip?.trip ?? null;
  const isArchived = activeTripRecord?.archivedAt !== null;

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex flex-wrap items-start justify-between gap-2.5 p-3 sm:p-4">
      {/* Left pill: Meridian logo + Trip Switcher */}
      <div ref={switcherRef} className="pointer-events-auto relative">
        <GlassPill className="flex items-center gap-1.5 px-2.5 py-1.5">
          <div className="flex items-center gap-2 pr-1">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-sky-400 to-sky-600 text-slate-950 shadow-sm">
              <Compass className="h-4 w-4" />
            </span>
            <span className="hidden text-xs font-semibold tracking-wide sm:inline">Meridian</span>
          </div>

          <span className="h-4 w-px bg-white/15" aria-hidden="true" />

          <button
            type="button"
            onClick={() => setSwitcherOpen((prev) => !prev)}
            aria-expanded={switcherOpen}
            aria-label="Switch trip"
            className="flex max-w-[190px] items-center gap-1.5 rounded-full px-2.5 py-1 text-left text-xs font-medium hover:bg-white/10"
          >
            <span className="truncate">
              {activeTripRecord ? activeTripRecord.title : "Select a trip"}
            </span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--glass-text-muted)]" />
          </button>
        </GlassPill>

        {switcherOpen ? (
          <GlassPanel className="absolute top-full left-0 mt-2 w-80 overflow-hidden p-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--glass-text-subtle)]" />
                <GlassInput
                  value={tripSearch}
                  onChange={(e) => setTripSearch(e.target.value)}
                  placeholder="Search trips..."
                  aria-label="Search trips"
                  className="py-1.5 pl-8 text-xs"
                />
              </div>
              <GlassButton
                size="sm"
                variant="primary"
                onClick={() => {
                  setSwitcherOpen(false);
                  onOpenCreateTrip();
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                New Trip
              </GlassButton>
            </div>

            <div className="mt-2.5 flex items-center gap-1 rounded-full border border-white/12 bg-white/5 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setTripFilter("active")}
                className={`flex-1 rounded-full py-1 font-medium transition ${
                  tripFilter === "active"
                    ? "bg-white/15 text-[var(--glass-text)]"
                    : "text-[var(--glass-text-muted)] hover:text-[var(--glass-text)]"
                }`}
              >
                Active
              </button>
              <button
                type="button"
                onClick={() => setTripFilter("archived")}
                className={`flex-1 rounded-full py-1 font-medium transition ${
                  tripFilter === "archived"
                    ? "bg-white/15 text-[var(--glass-text)]"
                    : "text-[var(--glass-text-muted)] hover:text-[var(--glass-text)]"
                }`}
              >
                Archived
              </button>
            </div>

            <div className="glass-scroll mt-2.5 max-h-56 space-y-1 overflow-y-auto pr-0.5">
              {filteredTrips.length === 0 ? (
                <p className="py-5 text-center text-xs text-[var(--glass-text-muted)]">
                  No {tripFilter} trips found
                </p>
              ) : (
                filteredTrips.map((item) => {
                  const selected = item.id === activeTripRecord?.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectTrip(item.id);
                        setSwitcherOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition ${
                        selected
                          ? "bg-[var(--glass-bg-active)] ring-1 ring-sky-400/40"
                          : "hover:bg-white/10"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium">{item.title}</p>
                        <p className="truncate text-[11px] text-[var(--glass-text-muted)]">
                          {item.destination || "No destination"}
                          {item.startDate ? ` - ${formatDateShort(item.startDate)}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full border border-white/12 bg-white/8 px-2 py-0.5 text-[10px] text-[var(--glass-text-muted)]">
                        {item.stopCount} stops
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            {activeTripRecord ? (
              <div className="mt-3 border-t border-white/12 pt-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <GlassButton
                    size="sm"
                    onClick={() => {
                      setSwitcherOpen(false);
                      onDuplicateTrip();
                    }}
                  >
                    <Copy className="h-3 w-3" />
                    Duplicate
                  </GlassButton>
                  {isOwner ? (
                    <GlassButton
                      size="sm"
                      onClick={() => {
                        setSwitcherOpen(false);
                        onToggleArchiveTrip();
                      }}
                    >
                      {isArchived ? (
                        <>
                          <ArchiveRestore className="h-3 w-3" />
                          Unarchive
                        </>
                      ) : (
                        <>
                          <Archive className="h-3 w-3" />
                          Archive
                        </>
                      )}
                    </GlassButton>
                  ) : null}
                </div>

                <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[var(--glass-text-muted)]">
                  <Download className="h-3 w-3 shrink-0" />
                  <span>Export:</span>
                  {(["ics", "gpx", "json"] as const).map((fmt) => (
                    <a
                      key={fmt}
                      href={exportTripUrl(activeTripRecord.id, fmt)}
                      download
                      className="rounded-full border border-white/12 bg-white/8 px-2 py-0.5 uppercase hover:bg-white/15 hover:text-[var(--glass-text)]"
                    >
                      .{fmt}
                    </a>
                  ))}
                </div>
              </div>
            ) : null}
          </GlassPanel>
        ) : null}
      </div>

      {/* Center pill: Day Scrubber + Weather */}
      {activeTripRecord ? (
        <GlassPill className="pointer-events-auto order-3 flex max-w-full items-center gap-1.5 px-2 py-1.5 lg:order-2 lg:max-w-[54vw]">
          <div className="glass-no-scrollbar flex items-center gap-1 overflow-x-auto">
            <button
              type="button"
              onClick={() => onSelectDay("all")}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition ${
                activeDayId === "all"
                  ? "bg-[var(--glass-bg-active)] text-[var(--glass-text)] ring-1 ring-sky-400/40"
                  : "text-[var(--glass-text-muted)] hover:bg-white/10 hover:text-[var(--glass-text)]"
              }`}
            >
              All
            </button>

            <button
              type="button"
              onClick={() => onSelectDay(null)}
              className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                activeDayId === null
                  ? "bg-[var(--glass-bg-active)] text-[var(--glass-text)] ring-1 ring-sky-400/40"
                  : "text-[var(--glass-text-muted)] hover:bg-white/10 hover:text-[var(--glass-text)]"
              }`}
            >
              <Inbox className="h-3 w-3" />
              <span>Inbox ({inboxCount})</span>
            </button>

            {sortedDays.map((day) => {
              const selected = activeDayId === day.id;
              const dayColor = getDayColor(day);
              return (
                <button
                  key={day.id}
                  type="button"
                  onClick={() => onSelectDay(day.id)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                    selected
                      ? "bg-[var(--glass-bg-active)] text-[var(--glass-text)] ring-1 ring-sky-400/40"
                      : "text-[var(--glass-text-muted)] hover:bg-white/10 hover:text-[var(--glass-text)]"
                  }`}
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: dayColor }}
                  />
                  <span>Day {day.dayIndex + 1}</span>
                  {day.date ? (
                    <span className="text-[10px] opacity-75">{formatDateShort(day.date)}</span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {canEdit ? (
            <GlassButton
              size="sm"
              variant="ghost"
              onClick={onAddDay}
              aria-label="Add day"
              title="Add day"
              className="h-7 shrink-0 rounded-full px-2 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Day</span>
            </GlassButton>
          ) : null}

          {weather ? (
            <>
              <span className="h-4 w-px shrink-0 bg-white/15" aria-hidden="true" />
              <div
                className="flex shrink-0 items-center gap-1.5 px-2 text-xs"
                title={`Weather for ${weather.date}`}
              >
                <WeatherIcon code={weather.weatherCode} />
                <span className="font-medium tabular-nums">
                  {weather.tempMinC !== null ? `${Math.round(weather.tempMinC)}°` : "-"} /{" "}
                  {weather.tempMaxC !== null ? `${Math.round(weather.tempMaxC)}°C` : "-"}
                </span>
                {weather.precipitationMm !== null && weather.precipitationMm > 0 ? (
                  <span className="text-[10px] text-sky-300 tabular-nums">
                    {weather.precipitationMm.toFixed(1)}mm
                  </span>
                ) : null}
              </div>
            </>
          ) : null}
        </GlassPill>
      ) : null}

      {/* Right pill: Live status, Presence, Paste Anything, Share, Theme, Account */}
      <GlassPill className="pointer-events-auto order-2 flex items-center gap-1.5 px-2 py-1.5 lg:order-3">
        <div
          className="flex items-center gap-1.5 px-1.5"
          title={wsConnected ? "Realtime sync connected" : "Realtime sync disconnected"}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              wsConnected
                ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]"
                : "bg-amber-400/80"
            }`}
          />
          {presence.length > 0 ? (
            <div className="flex -space-x-1.5">
              {presence.slice(0, 3).map((person) => (
                <span
                  key={person.clientId}
                  title={person.name}
                  className="flex h-6 w-6 items-center justify-center rounded-full border border-white/30 bg-sky-500/30 text-[10px] font-semibold"
                >
                  {getInitials(person.name)}
                </span>
              ))}
              {presence.length > 3 ? (
                <span className="flex h-6 w-6 items-center justify-center rounded-full border border-white/30 bg-white/15 text-[10px] font-medium">
                  +{presence.length - 3}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        {activeTripRecord && canEdit ? (
          <GlassButton size="sm" variant="primary" onClick={onOpenIngest}>
            <Sparkles className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Paste Anything</span>
          </GlassButton>
        ) : null}

        {activeTripRecord ? (
          <GlassButton size="sm" onClick={onOpenShare}>
            <Share2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Share</span>
          </GlassButton>
        ) : null}

        <GlassButton
          size="sm"
          variant="ghost"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
          title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
          className="h-8 w-8 rounded-full p-0"
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </GlassButton>

        <GlassButton
          size="sm"
          variant="ghost"
          onClick={onOpenAccount}
          aria-label="Account and settings"
          title="Account and settings"
          className="h-8 w-8 rounded-full p-0"
        >
          <User className="h-4 w-4" />
        </GlassButton>
      </GlassPill>
    </header>
  );
}
