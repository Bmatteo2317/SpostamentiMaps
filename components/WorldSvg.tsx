"use client";

import { useEffect, useMemo, useState } from "react";

type Ring = [number, number][];

type Feature = {
  properties?: { a2?: string; name?: string };
  geometry?: { type?: string; coordinates?: unknown };
};

type Collection = { features?: Feature[] };

type Props = {
  /** giorni trascorsi per codice nazione a due lettere */
  daysByCode: Map<string, number>;
  /** chiamata quando i confini sono pronti (o non si possono caricare) */
  onReady?: () => void;
  className?: string;
};

/** stessa scala di colore della mappa interattiva */
const SCALE = ["#cde9e1", "#8bcabc", "#41a091", "#187669", "#0b4d45"];

const W = 960;
const TOP = 84;
const BOTTOM = -58;
const PX = W / 360;
const H = Math.round((TOP - BOTTOM) * PX);

function fillFor(days: number, max: number): string {
  if (!days) return "#e7eae4";
  const ratio = max > 1 ? Math.log(days + 1) / Math.log(max + 1) : 0.5;
  const index = Math.min(SCALE.length - 1, 1 + Math.round(ratio * (SCALE.length - 2)));
  return SCALE[index];
}

/** anello → path SVG; il taglio sull'antimeridiano evita linee lunghe tutto il planisfero */
function ringPath(ring: Ring): string {
  if (!Array.isArray(ring) || ring.length < 3) return "";
  let out = "";
  let previous: number | null = null;
  for (const point of ring) {
    const lon = point[0];
    const lat = point[1];
    if (typeof lon !== "number" || typeof lat !== "number") continue;
    const x = (lon + 180) * PX;
    const y = (TOP - lat) * PX;
    out += `${previous === null || Math.abs(lon - previous) > 180 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    previous = lon;
  }
  return out ? `${out}Z` : "";
}

/** Polygon e MultiPolygon hanno profondità diversa: raccolgo gli anelli senza saperlo in anticipo */
function collectRings(value: unknown, out: Ring[]): void {
  if (!Array.isArray(value) || !value.length) return;
  const first = value[0];
  if (Array.isArray(first) && typeof first[0] === "number") {
    out.push(value as Ring);
    return;
  }
  for (const child of value) collectRings(child, out);
}

function pathsOf(feature: Feature): string[] {
  const geometry = feature.geometry;
  if (!geometry?.coordinates) return [];
  if (geometry.type !== "Polygon" && geometry.type !== "MultiPolygon") return [];
  const rings: Ring[] = [];
  collectRings(geometry.coordinates, rings);
  return rings.map(ringPath).filter(Boolean);
}

export default function WorldSvg({ daysByCode, onReady, className = "" }: Props) {
  const [geo, setGeo] = useState<Collection | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/geo/countries.json")
      .then((response) => {
        if (!response.ok) throw new Error("confini non disponibili");
        return response.json() as Promise<Collection>;
      })
      .then((data) => {
        if (!cancelled) setGeo(data);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) onReady?.();
      });
    return () => {
      cancelled = true;
    };
  }, [onReady]);

  const shapes = useMemo(() => {
    if (!geo?.features) return [];
    const max = Math.max(1, ...daysByCode.values());
    return geo.features
      .map((feature) => {
        const code = (feature.properties?.a2 ?? "").toUpperCase();
        const paths = pathsOf(feature);
        if (!paths.length) return null;
        const days = daysByCode.get(code) ?? 0;
        return {
          code: code || feature.properties?.name || "",
          name: feature.properties?.name ?? "",
          days,
          fill: fillFor(days, max),
          d: paths.join(" "),
        };
      })
      .filter((shape): shape is NonNullable<typeof shape> => Boolean(shape?.d));
  }, [geo, daysByCode]);

  if (failed) {
    return <p className="text-[10pt] text-gray-600">Mappa non disponibile.</p>;
  }

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={`w-full ${className}`}
      role="img"
      aria-label="Planisfero dei paesi visitati"
      preserveAspectRatio="xMidYMid meet"
    >
      <rect x="0" y="0" width={W} height={H} fill="#f4f6f4" />
      {shapes.map((shape, index) => (
        <path
          key={`${shape.code}-${index}`}
          d={shape.d}
          fill={shape.fill}
          fillRule="evenodd"
          stroke="#ffffff"
          strokeWidth={0.5}
        >
          <title>{shape.days ? `${shape.name}: ${shape.days} giorni` : shape.name}</title>
        </path>
      ))}
    </svg>
  );
}
