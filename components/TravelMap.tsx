"use client";

import { memo, useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import type { LatLngBounds, LayerGroup, Map as LeafletMap, Renderer } from "leaflet";

export type MapStop = {
  lat: number;
  lon: number;
  start: number;
  end: number;
  label?: string;
  meta?: string;
};

export type MapPoint = { lat: number; lon: number };

type Props = {
  stops: MapStop[];
  points?: MapPoint[];
  focus?: { lat: number; lon: number; zoom?: number } | null;
  height?: number | string;
  className?: string;
  interactive?: boolean;
  /** disegna l'anello bianco sul punto in focus */
  markFocus?: boolean;
};

type LeafletApi = typeof import("leaflet");

const HEAT_LIMIT = 6000;

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    switch (char) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });
}

function TravelMap({
  stops,
  points = [],
  focus = null,
  height = 320,
  className = "",
  interactive = true,
  markFocus = true,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<LayerGroup | null>(null);
  const focusLayerRef = useRef<LayerGroup | null>(null);
  const leafletRef = useRef<LeafletApi | null>(null);
  const rendererRef = useRef<Renderer | null>(null);
  const lastFocusRef = useRef<string>("");
  const fitRef = useRef<LatLngBounds | null>(null);
  const focusRef = useRef<{ lat: number; lon: number; zoom?: number } | null>(null);
  const sizeRef = useRef({ w: 0, h: 0 });
  const [ready, setReady] = useState(0);

  // la mappa si crea una volta sola: cambiare scheda non la ricostruisce
  useEffect(() => {
    let cancelled = false;
    const container = containerRef.current;

    (async () => {
      const mod = (await import("leaflet")) as unknown as { default?: LeafletApi } & LeafletApi;
      const L: LeafletApi = mod.default ?? mod;
      if (cancelled || !container || mapRef.current) return;
      leafletRef.current = L;

      const map = L.map(container, {
        zoomControl: interactive,
        scrollWheelZoom: false,
        worldCopyJump: true,
        attributionControl: true,
        preferCanvas: true,
        zoomAnimation: true,
        fadeAnimation: true,
        markerZoomAnimation: true,
      }).setView([42.5, 12.5], 5);

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        minZoom: 2,
        updateWhenIdle: true,
        keepBuffer: 4,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);

      layerRef.current = L.layerGroup().addTo(map);
      focusLayerRef.current = L.layerGroup().addTo(map);
      rendererRef.current = L.canvas({ padding: 0.5 });
      mapRef.current = map;
      setReady((value) => value + 1);
    })();

    // il contenitore cambia misura quando si passa da una scheda all'altra:
    // se era nascosto (0 px) ricalcolo anche l'inquadratura
    const observer =
      typeof ResizeObserver !== "undefined" && container
        ? new ResizeObserver(() => {
            const map = mapRef.current;
            if (!map || !container) return;
            const w = container.clientWidth;
            const h = container.clientHeight;
            const wasEmpty = sizeRef.current.w === 0 || sizeRef.current.h === 0;
            sizeRef.current = { w, h };
            if (w === 0 || h === 0) return;
            map.invalidateSize({ animate: false, pan: false });
            if (!wasEmpty) return;
            const focus = focusRef.current;
            if (focus) {
              map.setView([focus.lat, focus.lon], focus.zoom ?? 14, { animate: false });
            } else if (fitRef.current) {
              map.fitBounds(fitRef.current.pad(0.25), { maxZoom: 12, animate: false });
            }
          })
        : null;
    if (observer && container) observer.observe(container);

    return () => {
      cancelled = true;
      observer?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
      layerRef.current = null;
      focusLayerRef.current = null;
      leafletRef.current = null;
      rendererRef.current = null;
    };
  }, [interactive]);

  // disegna traccia e soste
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!L || !map || !layer) return;

    layer.clearLayers();
    const renderer = rendererRef.current ?? L.canvas({ padding: 0.5 });
    rendererRef.current = renderer;

    const step = Math.max(1, Math.ceil(points.length / HEAT_LIMIT));
    for (let index = 0; index < points.length; index += step) {
      const point = points[index];
      L.circleMarker([point.lat, point.lon], {
        radius: 2.6,
        stroke: false,
        fillColor: "#0f766e",
        fillOpacity: 0.16,
        renderer,
        interactive: false,
      }).addTo(layer);
    }

    let maxDuration = 1;
    for (const stop of stops) maxDuration = Math.max(maxDuration, stop.end - stop.start);

    // le soste più lunghe vengono disegnate per prime, così restano leggibili
    const ordered = [...stops].sort((a, b) => b.end - b.start - (a.end - a.start));
    for (const stop of ordered) {
      const ratio = Math.sqrt(Math.max(0, stop.end - stop.start) / maxDuration);
      const radius = 6 + 16 * ratio;
      const tooltip = `${stop.label ? `<strong>${escapeHtml(stop.label)}</strong>` : ""}${
        stop.meta ? `<br/>${escapeHtml(stop.meta)}` : ""
      }`;
      const marker = L.circleMarker([stop.lat, stop.lon], {
        radius,
        color: "#0f766e",
        weight: 1.4,
        fillColor: "#2dd4bf",
        fillOpacity: 0.32,
        renderer,
      }).addTo(layer);
      if (tooltip) marker.bindTooltip(tooltip, { direction: "top", offset: [0, -4], opacity: 0.95 });
    }

    if (!focus && stops.length) {
      const bounds = L.latLngBounds(stops.map((stop) => [stop.lat, stop.lon] as [number, number]));
      fitRef.current = bounds;
      map.fitBounds(bounds.pad(0.25), { maxZoom: 12, animate: false });
    }
  }, [stops, points, ready, focus]);

  // centra la mappa sul luogo scelto
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const focusLayer = focusLayerRef.current;
    if (!L || !map || !focusLayer) return;

    const key = focus ? `${focus.lat.toFixed(5)},${focus.lon.toFixed(5)},${focus.zoom ?? 14}` : "";
    if (key === lastFocusRef.current) return;
    lastFocusRef.current = key;
    focusRef.current = focus;
    focusLayer.clearLayers();
    if (!focus) return;

    map.setView([focus.lat, focus.lon], focus.zoom ?? 14, { animate: true });
    if (markFocus) {
      L.circleMarker([focus.lat, focus.lon], {
        radius: 15,
        color: "#10574e",
        weight: 2,
        fillColor: "#ffffff",
        fillOpacity: 0.15,
      }).addTo(focusLayer);
    }
  }, [focus, ready, markFocus]);

  return (
    <div
      ref={containerRef}
      className={`w-full overflow-hidden rounded-xl border border-ink/10 bg-[#e8eae7] ${className}`}
      style={{ height }}
      aria-label="Mappa dei luoghi visitati"
      role="img"
    />
  );
}

export default memo(TravelMap);
