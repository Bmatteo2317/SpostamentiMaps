"use client";

import { memo, useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import type { FeatureCollection, GeoJsonObject, Geometry } from "geojson";
import type { GeoJSON as LeafletGeoJSON, LatLngBounds, Map as LeafletMap } from "leaflet";
import { areaKey, type AreaScope } from "@/lib/italy";

export type MapArea = { code?: string; name: string; visits: number };

type Props = {
  scope: AreaScope;
  source: "countries" | "regions" | "provinces";
  areas: MapArea[];
  height?: number | string;
  className?: string;
  selected?: string | null;
  onSelect?: (name: string) => void;
};

type LeafletApi = typeof import("leaflet");
type AnyFeature = FeatureCollection<Geometry, Record<string, unknown>>;

const GEO_CACHE = new Map<string, Promise<AnyFeature>>();

function loadGeo(source: Props["source"]): Promise<AnyFeature> {
  let promise = GEO_CACHE.get(source);
  if (!promise) {
    promise = fetch(`/geo/${source}.json`).then((response) => {
      if (!response.ok) throw new Error(`Confini non disponibili (${response.status})`);
      return response.json() as Promise<AnyFeature>;
    });
    GEO_CACHE.set(source, promise);
  }
  return promise;
}

/** scala di colore: più soste, più scuro */
const SCALE = ["#cde9e1", "#8bcabc", "#41a091", "#187669", "#0b4d45"];

function fillFor(visits: number, max: number): string {
  if (!visits) return "#e7eae4";
  const ratio = Math.log(visits + 1) / Math.log(max + 1);
  const index = Math.min(SCALE.length - 1, 1 + Math.round(ratio * (SCALE.length - 2)));
  return SCALE[index];
}

function isDark(visits: number, max: number): boolean {
  return visits > 0 && Math.log(visits + 1) / Math.log(max + 1) > 0.55;
}

const WORLD_VIEW: [number, number, number] = [24, 10, 2];

function AreaMap({
  scope,
  source,
  areas,
  height = 380,
  className = "",
  selected = null,
  onSelect,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<LeafletGeoJSON | null>(null);
  const leafletRef = useRef<LeafletApi | null>(null);
  const boundsRef = useRef<LatLngBounds | null>(null);
  const sizeRef = useRef({ w: 0, h: 0 });
  const sourceRef = useRef<string>("");
  const [ready, setReady] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // mappa creata una sola volta; niente tile: restano solo i confini, è più veloce
  useEffect(() => {
    let cancelled = false;
    const container = containerRef.current;
    if (!container) return;
    let L: LeafletApi | null = null;

    // la scheda può essere nascosta: aspetto una misura vera, altrimenti il canvas resta 0×0
    const init = () => {
      if (cancelled || !L || mapRef.current) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;
      const map = L.map(container, {
        zoomControl: true,
        scrollWheelZoom: false,
        worldCopyJump: true,
        attributionControl: false,
        preferCanvas: true,
        minZoom: 1,
      }).setView([WORLD_VIEW[0], WORLD_VIEW[1]], WORLD_VIEW[2]);
      mapRef.current = map;
      sizeRef.current = { w, h };
      setReady((value) => value + 1);
    };

    (async () => {
      const mod = (await import("leaflet")) as unknown as { default?: LeafletApi } & LeafletApi;
      const api: LeafletApi = mod.default ?? mod;
      if (cancelled) return;
      L = api;
      leafletRef.current = api;
      init();
    })();

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            const map = mapRef.current;
            const w = container.clientWidth;
            const h = container.clientHeight;
            if (!map) {
              init();
              return;
            }
            const wasEmpty = sizeRef.current.w === 0 || sizeRef.current.h === 0;
            sizeRef.current = { w, h };
            if (w === 0 || h === 0) return;
            map.invalidateSize({ animate: false, pan: false });
            if (!wasEmpty) return;
            if (boundsRef.current?.isValid()) {
              map.fitBounds(boundsRef.current, { padding: [8, 8], animate: false });
            }
          })
        : null;
    observer?.observe(container);

    return () => {
      cancelled = true;
      observer?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
      layerRef.current = null;
      leafletRef.current = null;
      boundsRef.current = null;
    };
  }, []);

  // confini: disegna le aree visitate e colora in base al numero di soste
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map) return;
    let cancelled = false;

    const visitsByCode = new Map<string, number>();
    const visitsByName = new Map<string, number>();
    for (const area of areas) {
      if (area.code) visitsByCode.set(area.code.toUpperCase(), area.visits);
      visitsByName.set(areaKey(area.name, scope), area.visits);
    }

    const max = Math.max(1, ...areas.map((area) => area.visits));
    const selectedKey = selected ? areaKey(selected, scope) : "";

    loadGeo(source)
      .then((data) => {
        if (cancelled || !mapRef.current) return;
        layerRef.current?.remove();

        let visited: LatLngBounds | undefined;

        const layer = L.geoJSON(data as unknown as GeoJsonObject, {
          style: (feature) => {
            const props = (feature?.properties ?? {}) as Record<string, unknown>;
            const code = typeof props.a2 === "string" ? props.a2 : typeof props.code === "string" ? props.code : "";
            const name = typeof props.name === "string" ? props.name : "";
            const visits = visitsByCode.get(code.toUpperCase()) ?? visitsByName.get(areaKey(name, scope)) ?? 0;
            const isSelected = selectedKey !== "" && areaKey(name, scope) === selectedKey;
            return {
              color: isSelected ? "#0b3b35" : "#ffffff",
              weight: isSelected ? 2.4 : 0.6,
              fillColor: fillFor(visits, max),
              fillOpacity: visits ? 0.95 : 0.8,
              opacity: 1,
            };
          },
          onEachFeature: (feature, item) => {
            const props = (feature.properties ?? {}) as Record<string, unknown>;
            const code = typeof props.a2 === "string" ? props.a2 : typeof props.code === "string" ? props.code : "";
            const name = typeof props.name === "string" ? props.name : "";
            const visits = visitsByCode.get(code.toUpperCase()) ?? visitsByName.get(areaKey(name, scope)) ?? 0;
            const strong = isDark(visits, max) || (selectedKey !== "" && areaKey(name, scope) === selectedKey);
            if (visits > 0) {
              const bounds = (item as unknown as { getBounds?: () => LatLngBounds }).getBounds?.();
              if (bounds?.isValid()) {
                if (visited) visited.extend(bounds);
                else visited = bounds;
              }
            }
            item.bindTooltip(
              `<strong>${name}</strong><br/>${visits ? `${visits} ${visits === 1 ? "sosta" : "soste"}` : "non visitato"}`,
              { direction: "top", opacity: 0.95, className: strong ? "area-tip area-tip-dark" : "area-tip" },
            );
            item.on("click", () => onSelect?.(name));
          },
        }).addTo(map);
        layerRef.current = layer;

        if (sourceRef.current !== source) {
          sourceRef.current = source;
          if (source === "countries") {
            if (visited?.isValid()) {
              const bounds = visited.pad(0.45);
              boundsRef.current = bounds;
              map.fitBounds(bounds, { maxZoom: 3, animate: false });
            } else {
              map.setView([WORLD_VIEW[0], WORLD_VIEW[1]], WORLD_VIEW[2], { animate: false });
            }
          } else {
            const bounds = layer.getBounds();
            boundsRef.current = bounds;
            if (bounds.isValid()) map.fitBounds(bounds, { padding: [8, 8], animate: false });
          }
        }
        setError(null);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "Confini non disponibili");
      });

    return () => {
      cancelled = true;
    };
  }, [ready, source, scope, areas, selected, onSelect]);

  return (
    <div className={`relative w-full overflow-hidden rounded-xl border border-ink/10 bg-[#eef2ee] ${className}`} style={{ height }}>
      <div ref={containerRef} className="h-full w-full" role="img" aria-label="Mappa delle aree visitate" />
      {error ? (
        <div className="absolute inset-x-3 top-3 rounded-lg bg-white/95 px-3 py-2 text-[12px] text-red-700 shadow-sm">
          {error}
        </div>
      ) : null}
    </div>
  );
}

export default memo(AreaMap);
