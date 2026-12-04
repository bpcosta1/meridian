import { LocateFixed, MapPinPlus, Minus, Plus, X } from "lucide-react";
import {
  type GeoJSONSource,
  type GeoJSONSourceSpecification,
  LngLatBounds,
  Map as MapLibreMap,
  type MapMouseEvent,
  Marker,
  setWorkerUrl,
} from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTheme } from "../../lib/theme";
import {
  type Day,
  type GeoRoute,
  getDayColor,
  STOP_CATEGORY_META,
  type Stop,
} from "../../lib/types";
import { GlassButton, GlassPill } from "../glass/primitives";

setWorkerUrl(maplibreWorkerUrl);

const DEFAULT_CENTER: [number, number] = [-9.1393, 38.7223];
const DARK_STYLE_URL = "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";
const LIGHT_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";

const ROUTE_SOURCE_ID = "meridian-route-source";
const ROUTE_GLOW_LAYER_ID = "meridian-route-glow";
const ROUTE_LINE_LAYER_ID = "meridian-route-line";

export type TripMapStop = Pick<
  Stop,
  "id" | "name" | "category" | "lat" | "lng" | "dayId" | "position" | "visited" | "startTime"
>;

export interface TripMapProps {
  center: [number, number] | null;
  zoom?: number;
  stops: TripMapStop[];
  days: Day[];
  activeDayId: string | null | "all";
  selectedStopId: string | null;
  route: GeoRoute | null;
  canEdit?: boolean;
  onSelectStop: (stopId: string | null) => void;
  onDropPin?: (coords: { lat: number; lng: number }) => Promise<void>;
}

function buildRouteFeatureCollection(route: GeoRoute | null): GeoJSONSourceSpecification["data"] {
  if (!route || route.geometry.coordinates.length < 2) {
    return { type: "FeatureCollection", features: [] };
  }
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: { isFallback: route.isFallback },
        geometry: {
          type: "LineString",
          coordinates: route.geometry.coordinates,
        },
      },
    ],
  };
}

function applyRouteToMap(map: MapLibreMap, route: GeoRoute | null) {
  if (!map.isStyleLoaded()) return;

  const data = buildRouteFeatureCollection(route);
  const existingSource = map.getSource(ROUTE_SOURCE_ID) as GeoJSONSource | undefined;

  if (!existingSource) {
    map.addSource(ROUTE_SOURCE_ID, {
      type: "geojson",
      data,
    });
  } else {
    existingSource.setData(data);
  }

  if (!map.getLayer(ROUTE_GLOW_LAYER_ID)) {
    map.addLayer({
      id: ROUTE_GLOW_LAYER_ID,
      type: "line",
      source: ROUTE_SOURCE_ID,
      layout: {
        "line-join": "round",
        "line-cap": "round",
      },
      paint: {
        "line-color": "#38bdf8",
        "line-width": 10,
        "line-opacity": 0.24,
        "line-blur": 4,
      },
    });
  }

  if (!map.getLayer(ROUTE_LINE_LAYER_ID)) {
    map.addLayer({
      id: ROUTE_LINE_LAYER_ID,
      type: "line",
      source: ROUTE_SOURCE_ID,
      layout: {
        "line-join": "round",
        "line-cap": "round",
      },
      paint: {
        "line-color": "#38bdf8",
        "line-width": 3.5,
        "line-opacity": 0.95,
      },
    });
  }

  const dashArray = route?.isFallback ? [2, 2] : [1, 0];
  map.setPaintProperty(ROUTE_LINE_LAYER_ID, "line-dasharray", dashArray);
  map.setPaintProperty(ROUTE_GLOW_LAYER_ID, "line-opacity", route?.isFallback ? 0.12 : 0.28);
}

function createPinSvg(): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "14");
  svg.setAttribute("height", "14");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2.4");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");

  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z");
  const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  circle.setAttribute("cx", "12");
  circle.setAttribute("cy", "10");
  circle.setAttribute("r", "3");
  svg.appendChild(path);
  svg.appendChild(circle);
  return svg;
}

function createCheckSvg(): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "9");
  svg.setAttribute("height", "9");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "#04131f");
  svg.setAttribute("stroke-width", "3.2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");

  const poly = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
  poly.setAttribute("points", "20 6 9 17 4 12");
  svg.appendChild(poly);
  return svg;
}

export function TripMap({
  center,
  zoom = 12,
  stops,
  days,
  activeDayId,
  selectedStopId,
  route,
  canEdit = false,
  onSelectStop,
  onDropPin,
}: TripMapProps) {
  const { theme } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const styleUrlRef = useRef<string>(theme === "dark" ? DARK_STYLE_URL : LIGHT_STYLE_URL);
  const routeRef = useRef<GeoRoute | null>(route);
  const dropPinModeRef = useRef(false);
  const hasInitialFitRef = useRef(false);
  const lastCenterKeyRef = useRef<string>("");

  const [dropPinMode, setDropPinMode] = useState(false);
  const [droppingPin, setDroppingPin] = useState(false);

  const onSelectStopRef = useRef(onSelectStop);
  onSelectStopRef.current = onSelectStop;

  const onDropPinRef = useRef(onDropPin);
  onDropPinRef.current = onDropPin;

  routeRef.current = route;
  dropPinModeRef.current = dropPinMode;

  const daysById = useMemo(() => {
    const map = new Map<string, Day>();
    for (const d of days) {
      map.set(d.id, d);
    }
    return map;
  }, [days]);

  const visibleGeoStops = useMemo(() => {
    return stops
      .filter((s) => s.lat !== null && s.lng !== null)
      .filter((s) => {
        if (activeDayId === "all") return true;
        return s.dayId === activeDayId;
      });
  }, [stops, activeDayId]);

  const fitVisibleStops = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;

    if (visibleGeoStops.length >= 2) {
      const bounds = new LngLatBounds();
      for (const s of visibleGeoStops) {
        if (s.lng !== null && s.lat !== null) {
          bounds.extend([s.lng, s.lat]);
        }
      }
      const isNarrow = typeof window !== "undefined" && window.innerWidth < 768;
      map.fitBounds(bounds, {
        padding: isNarrow
          ? { top: 96, bottom: 200, left: 48, right: 48 }
          : { top: 100, bottom: 90, left: 410, right: 90 },
        maxZoom: 15,
        duration: 700,
      });
      return;
    }

    if (visibleGeoStops.length === 1) {
      const only = visibleGeoStops[0]!;
      if (only.lng !== null && only.lat !== null) {
        map.flyTo({
          center: [only.lng, only.lat],
          zoom: Math.max(zoom, 13.5),
          duration: 700,
        });
        return;
      }
    }

    map.flyTo({
      center: center ?? DEFAULT_CENTER,
      zoom,
      duration: 700,
    });
  }, [visibleGeoStops, center, zoom]);

  // Initialize MapLibre instance
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const initialStyle = theme === "dark" ? DARK_STYLE_URL : LIGHT_STYLE_URL;
    styleUrlRef.current = initialStyle;

    const map = new MapLibreMap({
      container: el,
      style: initialStyle,
      center: center ?? DEFAULT_CENTER,
      zoom,
      attributionControl: { compact: true },
    });

    mapRef.current = map;

    const handleStyleLoad = () => {
      applyRouteToMap(map, routeRef.current);
    };

    const handleMapClick = (e: MapMouseEvent) => {
      if (dropPinModeRef.current && onDropPinRef.current) {
        const coords = { lat: e.lngLat.lat, lng: e.lngLat.lng };
        setDroppingPin(true);
        void Promise.resolve(onDropPinRef.current(coords)).finally(() => {
          setDroppingPin(false);
          setDropPinMode(false);
        });
        return;
      }
      onSelectStopRef.current(null);
    };

    map.on("style.load", handleStyleLoad);
    map.on("click", handleMapClick);

    return () => {
      map.off("style.load", handleStyleLoad);
      map.off("click", handleMapClick);
      for (const marker of markersRef.current) {
        marker.remove();
      }
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
    // Run only once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch map style on theme change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const nextStyle = theme === "dark" ? DARK_STYLE_URL : LIGHT_STYLE_URL;
    if (styleUrlRef.current === nextStyle) return;
    styleUrlRef.current = nextStyle;
    map.setStyle(nextStyle);
  }, [theme]);

  // Update route layer whenever route changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    applyRouteToMap(map, route);
  }, [route]);

  // Update cursor when Drop Pin mode toggles
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().style.cursor = dropPinMode ? "crosshair" : "";
  }, [dropPinMode]);

  // Cancel Drop Pin mode if editing becomes unavailable or Escape is pressed
  useEffect(() => {
    if (!canEdit && dropPinMode) {
      setDropPinMode(false);
    }
  }, [canEdit, dropPinMode]);

  useEffect(() => {
    if (!dropPinMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDropPinMode(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dropPinMode]);

  // Initial fit and center changes
  useEffect(() => {
    const centerKey = center ? `${center[0].toFixed(4)},${center[1].toFixed(4)}` : "default";
    if (lastCenterKeyRef.current !== centerKey) {
      lastCenterKeyRef.current = centerKey;
      hasInitialFitRef.current = false;
    }

    if (!hasInitialFitRef.current) {
      if (visibleGeoStops.length > 0) {
        hasInitialFitRef.current = true;
        fitVisibleStops();
      } else if (mapRef.current && center) {
        hasInitialFitRef.current = true;
        mapRef.current.flyTo({ center, zoom, duration: 700 });
      }
    }
  }, [center, zoom, visibleGeoStops, fitVisibleStops]);

  // Fly to selected stop
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedStopId) return;
    const target = stops.find((s) => s.id === selectedStopId);
    if (!target || target.lat === null || target.lng === null) return;

    map.flyTo({
      center: [target.lng, target.lat],
      zoom: Math.max(map.getZoom(), 14),
      speed: 1.2,
      essential: true,
    });
  }, [selectedStopId, stops]);

  // Render Liquid Glass markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    for (const marker of markersRef.current) {
      marker.remove();
    }
    markersRef.current = [];

    for (const stop of visibleGeoStops) {
      if (stop.lat === null || stop.lng === null) continue;

      const day = stop.dayId ? daysById.get(stop.dayId) : null;
      const color = getDayColor(day);
      const isSelected = stop.id === selectedStopId;
      const isInbox = stop.dayId === null;
      const catLabel = STOP_CATEGORY_META[stop.category]?.label ?? "Place";

      const markerRoot = document.createElement("div");
      markerRoot.style.zIndex = isSelected ? "10" : "1";

      const inner = document.createElement("div");
      inner.style.position = "relative";
      inner.style.display = "flex";
      inner.style.alignItems = "center";
      inner.style.justifyContent = "center";

      if (isSelected) {
        const pulse = document.createElement("span");
        pulse.className = "marker-pulse-ring";
        pulse.style.position = "absolute";
        pulse.style.inset = "-7px";
        pulse.style.borderRadius = "9999px";
        pulse.style.border = `2px solid ${color}`;
        pulse.style.background = `${color}33`;
        pulse.style.pointerEvents = "none";
        inner.appendChild(pulse);
      }

      const btn = document.createElement("button");
      btn.type = "button";
      btn.ariaLabel = `${stop.name} (${catLabel})`;
      btn.title = stop.startTime ? `${stop.name} (${stop.startTime})` : stop.name;
      btn.style.position = "relative";
      btn.style.display = "inline-flex";
      btn.style.alignItems = "center";
      btn.style.justifyContent = "center";
      btn.style.minWidth = isSelected ? "36px" : "30px";
      btn.style.height = isSelected ? "36px" : "30px";
      btn.style.padding = "0 6px";
      btn.style.borderRadius = "9999px";
      btn.style.border = isSelected ? "2px solid #ffffff" : "1.5px solid rgba(255, 255, 255, 0.72)";
      btn.style.background = `linear-gradient(145deg, ${color}, ${color}cc)`;
      btn.style.color = "#04131f";
      btn.style.fontWeight = "700";
      btn.style.fontSize = "12px";
      btn.style.lineHeight = "1";
      btn.style.cursor = "pointer";
      btn.style.boxShadow = isSelected
        ? `0 0 0 4px ${color}44, 0 10px 24px rgba(2, 6, 23, 0.5)`
        : "0 6px 16px rgba(2, 6, 23, 0.4)";
      btn.style.backdropFilter = "blur(10px)";
      btn.style.transition = "transform 160ms ease, box-shadow 160ms ease";

      if (isInbox) {
        btn.appendChild(createPinSvg());
      } else {
        const num = document.createElement("span");
        num.textContent = String(stop.position + 1);
        btn.appendChild(num);
      }

      if (stop.visited) {
        const badge = document.createElement("span");
        badge.style.position = "absolute";
        badge.style.top = "-4px";
        badge.style.right = "-4px";
        badge.style.width = "14px";
        badge.style.height = "14px";
        badge.style.borderRadius = "9999px";
        badge.style.background = "#34d399";
        badge.style.border = "1.5px solid #ffffff";
        badge.style.display = "flex";
        badge.style.alignItems = "center";
        badge.style.justifyContent = "center";
        badge.appendChild(createCheckSvg());
        btn.appendChild(badge);
      }

      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (dropPinModeRef.current) return;
        onSelectStopRef.current(stop.id);
      });

      inner.appendChild(btn);
      markerRoot.appendChild(inner);

      const marker = new Marker({ element: markerRoot, anchor: "center" })
        .setLngLat([stop.lng, stop.lat])
        .addTo(map);

      markersRef.current.push(marker);
    }
  }, [visibleGeoStops, daysById, selectedStopId]);

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div ref={containerRef} className="h-full w-full" />

      {dropPinMode ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-20 flex justify-center px-4">
          <GlassPill className="pointer-events-auto flex items-center gap-2.5 px-4 py-2 text-xs font-medium">
            <MapPinPlus className="h-4 w-4 text-[var(--glass-accent)]" />
            <span>
              {droppingPin
                ? "Dropping stop at selected location..."
                : "Click anywhere on the map to drop a stop"}
            </span>
            <button
              type="button"
              onClick={() => setDropPinMode(false)}
              aria-label="Cancel drop pin mode"
              className="rounded-full p-1 text-[var(--glass-text-muted)] hover:bg-white/10 hover:text-[var(--glass-text)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </GlassPill>
        </div>
      ) : null}

      <div className="pointer-events-none fixed right-3 bottom-12 z-20 flex flex-col items-end gap-2">
        <GlassPill className="pointer-events-auto flex items-center gap-1 p-1.5">
          <GlassButton
            size="sm"
            variant="ghost"
            onClick={() => mapRef.current?.zoomIn({ duration: 220 })}
            aria-label="Zoom in"
            title="Zoom in"
            className="h-8 w-8 rounded-full p-0"
          >
            <Plus className="h-4 w-4" />
          </GlassButton>
          <GlassButton
            size="sm"
            variant="ghost"
            onClick={() => mapRef.current?.zoomOut({ duration: 220 })}
            aria-label="Zoom out"
            title="Zoom out"
            className="h-8 w-8 rounded-full p-0"
          >
            <Minus className="h-4 w-4" />
          </GlassButton>
          <GlassButton
            size="sm"
            variant="ghost"
            onClick={fitVisibleStops}
            aria-label="Fit route to view"
            title="Fit route"
            className="h-8 w-8 rounded-full p-0"
          >
            <LocateFixed className="h-4 w-4" />
          </GlassButton>
          {canEdit && onDropPin ? (
            <GlassButton
              size="sm"
              variant={dropPinMode ? "primary" : "ghost"}
              onClick={() => setDropPinMode((prev) => !prev)}
              aria-label="Toggle drop pin mode"
              aria-pressed={dropPinMode}
              title="Drop pin on map"
              className="h-8 rounded-full px-2.5 text-xs"
            >
              <MapPinPlus className="h-4 w-4" />
              <span className="hidden sm:inline">Drop Pin</span>
            </GlassButton>
          ) : null}
        </GlassPill>
      </div>
    </div>
  );
}
