import { haversine, isValidLatLon } from "./geo";
import { localDateKey } from "./format";
import type { ParsedPoint, ParsedStop, ParseResult } from "./types";

/** Distanza massima tra i punti di una stessa sosta */
export const STOP_RADIUS_M = 150;
/** Durata minima perché un gruppo di punti diventi una sosta */
export const MIN_STOP_MS = 10 * 60 * 1000;
/** Se passa troppo tempo tra due punti, la sosta viene chiusa */
const MAX_GAP_MS = 6 * 60 * 60 * 1000;
/** Velocità oltre la quale il salto tra due punti non è credibile */
const MAX_SPEED_KMH = 1000;
/** Numero massimo di punti grezzi conservati per la mappa */
const MAX_POINTS_KEPT = 20000;

type WalkContext = {
  points: ParsedPoint[];
  visits: ParsedStop[];
  /** punti già letti: lo stesso punto compare in più livelli del JSON */
  seen: Set<string>;
};

/* -------------------------------------------------------------------------- */
/*                       Lettura tollerante dei valori                        */
/* -------------------------------------------------------------------------- */

function toNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const cleaned = value.trim().replace(",", ".").replace(/[^\d.+-eE]/g, "");
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** Accetta "geo:52.34,4.87", "12.34°, 56.78°", "12.34, 56.78" */
function parseCoordString(value: string): { lat: number; lon: number } | null {
  const text = value.trim();
  if (!text) return null;
  const geo = text.match(/geo:\s*(-?\d+(?:[.,]\d+)?)\s*,\s*(-?\d+(?:[.,]\d+)?)/i);
  if (geo) {
    const lat = Number(geo[1].replace(",", "."));
    const lon = Number(geo[2].replace(",", "."));
    return isValidLatLon(lat, lon) ? { lat, lon } : null;
  }
  const pair = text.match(/(-?\d+(?:[.,]\d+)?)\s*°?\s*[,;]\s*(-?\d+(?:[.,]\d+)?)\s*°?/);
  if (pair) {
    const lat = Number(pair[1].replace(",", "."));
    const lon = Number(pair[2].replace(",", "."));
    return isValidLatLon(lat, lon) ? { lat, lon } : null;
  }
  return null;
}

/** Estrae coordinate da un oggetto o da una stringa, in tutte le forme note */
export function coordOf(input: unknown): { lat: number; lon: number } | null {
  if (!input) return null;
  if (typeof input === "string") return parseCoordString(input);
  if (typeof input !== "object") return null;

  const obj = input as Record<string, unknown>;

  for (const key of ["LatLng", "latLng", "point", "placeLocation", "geo"]) {
    const value = obj[key];
    if (typeof value === "string") {
      const parsed = parseCoordString(value);
      if (parsed) return parsed;
    } else if (value && typeof value === "object") {
      // "point": { latE7, lngE7 } (Timeline Edits e export del telefono)
      const parsed = coordOf(value);
      if (parsed) return parsed;
    }
  }

  // latitudeE7 / longitudeE7 (a volte stringhe)
  const latE7 = toNumber(obj.latitudeE7 ?? obj.latE7);
  const lonE7 = toNumber(obj.longitudeE7 ?? obj.lngE7);
  if (latE7 !== null && lonE7 !== null) {
    const lat = latE7 / 1e7;
    const lon = lonE7 / 1e7;
    if (isValidLatLon(lat, lon)) return { lat, lon };
  }

  // lat/lon in gradi
  let lat = toNumber(obj.latitude) ?? toNumber(obj.lat) ?? toNumber(obj.Lat);
  let lon = toNumber(obj.longitude) ?? toNumber(obj.lng) ?? toNumber(obj.lon) ?? toNumber(obj.Lon);
  if (lat !== null && lon !== null) {
    // alcuni export usano "latitude"/"longitude" ma con valori E7
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      lat = lat / 1e7;
      lon = lon / 1e7;
    }
    if (isValidLatLon(lat, lon)) return { lat, lon };
  }

  return null;
}

/** Converte timestamp in millisecondi (epoch s / ms / µs, ISO, {seconds, nanos}) */
export function timeOf(value: unknown): number | null {
  if (value === null || value === undefined) return null;

  if (typeof value === "number") return normalizeEpoch(value);

  if (typeof value === "string") {
    const text = value.trim();
    if (!text) return null;
    if (/^\d+(\.\d+)?$/.test(text)) return normalizeEpoch(Number(text));
    const parsed = Date.parse(text);
    return Number.isFinite(parsed) ? parsed : null;
  }

  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (obj.timestampMs !== undefined) return timeOf(obj.timestampMs);
    if (obj.seconds !== undefined) {
      const seconds = toNumber(obj.seconds);
      if (seconds === null) return null;
      const nanos = toNumber(obj.nanos) ?? 0;
      return Math.round(seconds * 1000 + nanos / 1e6);
    }
    if (obj.value !== undefined) return timeOf(obj.value);
  }

  return null;
}

function normalizeEpoch(n: number): number | null {
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n > 1e14) return Math.round(n / 1000); // microsecondi
  if (n > 1e11) return Math.round(n); // millisecondi
  if (n > 1e8) return Math.round(n * 1000); // secondi
  return null;
}

function rangeOf(input: unknown): { start: number | null; end: number | null } | null {
  if (!input || typeof input !== "object") return null;
  const obj = input as Record<string, unknown>;

  let start =
    timeOf(obj.startTime) ?? timeOf(obj.startTimestamp) ?? timeOf(obj.start_time) ?? timeOf(obj.start);
  let end = timeOf(obj.endTime) ?? timeOf(obj.endTimestamp) ?? timeOf(obj.end_time) ?? timeOf(obj.end);

  if (start === null && end === null && obj.duration && typeof obj.duration === "object") {
    const duration = obj.duration as Record<string, unknown>;
    start = timeOf(duration.startTimestamp) ?? timeOf(duration.startTime) ?? timeOf(duration.start);
    end = timeOf(duration.endTimestamp) ?? timeOf(duration.endTime) ?? timeOf(duration.end);
  }

  if (start === null && end === null) return null;
  if (start === null && end !== null) start = end;
  if (end === null && start !== null) end = start;
  return { start, end };
}

function nameOf(...candidates: unknown[]): string | undefined {
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim() && candidate.trim().toLowerCase() !== "unknown") {
      return candidate.trim();
    }
    if (candidate && typeof candidate === "object") {
      const obj = candidate as Record<string, unknown>;
      const nested = nameOf(obj.name, obj.placeName, obj.address, obj.label);
      if (nested) return nested;
    }
  }
  return undefined;
}

/* -------------------------------------------------------------------------- */
/*                         Riconoscimento del formato                         */
/* -------------------------------------------------------------------------- */

export function detectFormat(root: unknown): string {
  if (Array.isArray(root)) {
    const first = root.find((item) => item && typeof item === "object") as Record<string, unknown> | undefined;
    if (first) {
      if ("latitudeE7" in first || "latitude" in first || "longitudeE7" in first) {
        return "Records.json (Google Takeout)";
      }
      if ("semanticSegments" in first || "startTime" in first || "visit" in first || "activity" in first) {
        return "Timeline Android (esportazione telefono)";
      }
    }
    return "Timeline Android (esportazione telefono)";
  }

  if (root && typeof root === "object") {
    const obj = root as Record<string, unknown>;
    if (Array.isArray(obj.semanticSegments)) return "Timeline Google (semanticSegments)";
    if (Array.isArray(obj.timelineEdits)) return "Timeline Edits (Google)";
    if (obj.deviceSettings || obj.retentionWindowDays) return "Impostazioni Timeline";
    if (Array.isArray(obj.timelineObjects)) return "Google Takeout (Cronologia posizioni semantiche)";
    if (Array.isArray(obj.locations)) return "Records.json (Google Takeout)";
    if (Array.isArray(obj.items)) return "Google Takeout (items)";
  }

  return "Formato non riconosciuto";
}

/* -------------------------------------------------------------------------- */
/*                              Visita dell'albero                            */
/* -------------------------------------------------------------------------- */

function walk(
  node: unknown,
  ctx: WalkContext,
  depth: number,
  inherited: { start: number | null; end: number | null } | null = null,
): void {
  if (node === null || node === undefined || depth > 40) return;

  if (Array.isArray(node)) {
    for (const item of node) walk(item, ctx, depth + 1, inherited);
    return;
  }

  if (typeof node !== "object") return;
  const obj = node as Record<string, unknown>;

  // il periodo può stare nel genitore: { startTime, segment: { visit } }
  const local = rangeOf(obj);
  const visitRange = local ?? inherited;

  const pushPoint = (coord: { lat: number; lon: number } | null, time: number | null) => {
    if (!coord || time === null) return;
    const key = `${coord.lat.toFixed(6)}|${coord.lon.toFixed(6)}|${time}`;
    if (ctx.seen.has(key)) return;
    ctx.seen.add(key);
    ctx.points.push({ lat: coord.lat, lon: coord.lon, t: time });
  };

  // 1. Formato telefono: { startTime, endTime, visit: { topCandidate: { placeLocation } } }
  const visit = obj.visit as Record<string, unknown> | undefined;
  if (visit && typeof visit === "object") {
    const top = (visit.topCandidate ?? {}) as Record<string, unknown>;
    const coord =
      coordOf(top.placeLocation) ??
      coordOf(visit.placeLocation) ??
      coordOf(top.place) ??
      coordOf(top.waypointLocation);
    if (coord && visitRange?.start !== null && visitRange?.start !== undefined) {
      ctx.visits.push({
        lat: coord.lat,
        lon: coord.lon,
        start: visitRange.start,
        end: Math.max(visitRange.start, visitRange.end ?? visitRange.start),
        name: nameOf(top.name, visit.name),
        placeId: typeof top.placeId === "string" ? top.placeId : undefined,
        source: "visit",
      });
      pushPoint(coord, visitRange.start);
    }
  }

  // 2. Takeout: { placeVisit: { location, duration } }
  const placeVisit = obj.placeVisit as Record<string, unknown> | undefined;
  if (placeVisit && typeof placeVisit === "object") {
    const location = (placeVisit.location ?? {}) as Record<string, unknown>;
    const coord = coordOf(location);
    const placeRange = rangeOf(placeVisit) ?? visitRange;
    if (coord && placeRange?.start != null) {
      ctx.visits.push({
        lat: coord.lat,
        lon: coord.lon,
        start: placeRange.start,
        end: Math.max(placeRange.start, placeRange.end ?? placeRange.start),
        name: nameOf(location.name, location.address, placeVisit.name),
        placeId: typeof location.placeId === "string" ? location.placeId : undefined,
        source: "visit",
      });
      pushPoint(coord, placeRange.start);
    }
  }

  // 3. Formato telefono: { activity: { start: { latLng }, end: { latLng } } }
  const activity = obj.activity as Record<string, unknown> | undefined;
  if (activity && typeof activity === "object") {
    const start = activity.start as Record<string, unknown> | undefined;
    const end = activity.end as Record<string, unknown> | undefined;
    pushPoint(coordOf(start?.latLng) ?? coordOf(start), local?.start ?? null);
    pushPoint(coordOf(end?.latLng) ?? coordOf(end), local?.end ?? null);
  }

  // 4. Takeout: { activitySegment: { startLocation, endLocation, duration } }
  const segment = obj.activitySegment as Record<string, unknown> | undefined;
  if (segment && typeof segment === "object") {
    const segmentRange = rangeOf(segment) ?? local;
    pushPoint(coordOf(segment.startLocation), segmentRange?.start ?? null);
    pushPoint(coordOf(segment.endLocation), segmentRange?.end ?? null);
  }

  // 5. Traccia puntuale: timelinePath: [{ point, time }]
  const timelinePath = obj.timelinePath;
  if (Array.isArray(timelinePath)) {
    for (const entry of timelinePath) {
      if (!entry || typeof entry !== "object") continue;
      const item = entry as Record<string, unknown>;
      pushPoint(coordOf(item.point) ?? coordOf(item.latLng), timeOf(item.time) ?? timeOf(item.timestamp));
    }
  }

  // 6. rawSignals: { position: { LatLng }, time }
  const position = obj.position;
  if (position && typeof position === "object") {
    const at = timeOf(obj.time) ?? timeOf(obj.timestamp) ?? local?.start ?? null;
    pushPoint(coordOf(position), at);
  }

  // 7. Punto grezzo generico (Records.json, { latLng, timestamp }, …)
  const direct = coordOf(obj);
  if (direct) {
    const at =
      timeOf(obj.timestamp) ??
      timeOf(obj.time) ??
      timeOf(obj.timestampMs) ??
      local?.start ??
      null;
    pushPoint(direct, at);
  }

  for (const key of Object.keys(obj)) {
    const value = obj[key];
    if (value && typeof value === "object") walk(value, ctx, depth + 1, visitRange);
  }
}

/* -------------------------------------------------------------------------- */
/*                          Pulizia e raggruppamento                          */
/* -------------------------------------------------------------------------- */

function overlapsOrTouches(a: ParsedStop, b: ParsedStop, toleranceMs = 15 * 60 * 1000): boolean {
  return a.start <= b.end + toleranceMs && b.start <= a.end + toleranceMs;
}

function dedupeVisits(visits: ParsedStop[]): ParsedStop[] {
  const sorted = [...visits]
    .filter((v) => Number.isFinite(v.lat) && Number.isFinite(v.lon) && Number.isFinite(v.start))
    .map((v) => (v.end < v.start ? { ...v, end: v.start } : v))
    .sort((a, b) => a.start - b.start);

  const out: ParsedStop[] = [];
  for (const visit of sorted) {
    const previous = out[out.length - 1];
    if (previous) {
      const samePlaceId = previous.placeId && visit.placeId && previous.placeId === visit.placeId;
      const near = haversine(previous, visit) < 250;
      if ((samePlaceId || near) && overlapsOrTouches(previous, visit, 5 * 60 * 1000)) {
        previous.end = Math.max(previous.end, visit.end);
        if (!previous.name && visit.name) previous.name = visit.name;
        continue;
      }
    }
    out.push({ ...visit });
  }
  return out;
}

/**
 * Raggruppa i punti in soste: punti entro ~150 m, con una permanenza di almeno 10 minuti.
 */
export function clusterPoints(points: ParsedPoint[]): ParsedStop[] {
  if (!points.length) return [];
  const sorted = [...points].sort((a, b) => a.t - b.t);

  const stops: ParsedStop[] = [];
  let cluster: ParsedPoint[] = [];
  let sumLat = 0;
  let sumLon = 0;

  const flush = () => {
    if (cluster.length < 2) {
      cluster = [];
      sumLat = 0;
      sumLon = 0;
      return;
    }
    const start = cluster[0].t;
    const end = cluster[cluster.length - 1].t;
    if (end - start >= MIN_STOP_MS) {
      stops.push({
        lat: sumLat / cluster.length,
        lon: sumLon / cluster.length,
        start,
        end,
        source: "cluster",
      });
    }
    cluster = [];
    sumLat = 0;
    sumLon = 0;
  };

  for (const point of sorted) {
    if (!cluster.length) {
      cluster = [point];
      sumLat = point.lat;
      sumLon = point.lon;
      continue;
    }
    const previous = cluster[cluster.length - 1];
    const gap = point.t - previous.t;
    if (gap > MAX_GAP_MS) {
      flush();
      cluster = [point];
      sumLat = point.lat;
      sumLon = point.lon;
      continue;
    }
    const center = { lat: sumLat / cluster.length, lon: sumLon / cluster.length };
    if (haversine(center, point) <= STOP_RADIUS_M) {
      cluster.push(point);
      sumLat += point.lat;
      sumLon += point.lon;
    } else {
      flush();
      cluster = [point];
      sumLat = point.lat;
      sumLon = point.lon;
    }
  }
  flush();
  return stops;
}

/** Unisce le visite già presenti nel file con le soste trovate dai punti */
export function mergeStops(visits: ParsedStop[], clusters: ParsedStop[]): ParsedStop[] {
  const out = dedupeVisits(visits);
  for (const cluster of clusters) {
    const duplicate = out.some(
      (visit) => haversine(visit, cluster) < 250 && overlapsOrTouches(visit, cluster),
    );
    if (!duplicate) out.push(cluster);
  }
  return out.sort((a, b) => a.start - b.start);
}

/** Stima i km percorsi, scartando i salti impossibili (velocità oltre 1000 km/h) */
export function estimateKm(points: ParsedPoint[]): { total: number; byDay: Record<string, number> } {
  const sorted = [...points].sort((a, b) => a.t - b.t);
  const byDay: Record<string, number> = {};
  let total = 0;

  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1];
    const b = sorted[i];
    const seconds = (b.t - a.t) / 1000;
    if (seconds <= 0 || seconds > 12 * 3600) continue;
    const meters = haversine(a, b);
    if (meters < 15) continue;
    if (meters / seconds > (MAX_SPEED_KMH * 1000) / 3600) continue;
    total += meters;
    const day = localDateKey(a.t);
    byDay[day] = (byDay[day] ?? 0) + meters / 1000;
  }

  return { total: total / 1000, byDay };
}

function downsample(points: ParsedPoint[]): ParsedPoint[] {
  if (points.length <= MAX_POINTS_KEPT) return points;
  const stride = Math.ceil(points.length / MAX_POINTS_KEPT);
  const out: ParsedPoint[] = [];
  for (let i = 0; i < points.length; i += stride) out.push(points[i]);
  const last = points[points.length - 1];
  if (out[out.length - 1] !== last) out.push(last);
  return out;
}

/* -------------------------------------------------------------------------- */
/*                                  Entry point                               */
/* -------------------------------------------------------------------------- */

export function parseTimeline(input: unknown): ParseResult {
  const format = detectFormat(input);
  const ctx: WalkContext = { points: [], visits: [], seen: new Set() };
  walk(input, ctx, 0);

  const points = ctx.points;
  const pointCount = points.length;

  const clusters = clusterPoints(points);
  const stops = mergeStops(ctx.visits, clusters);
  const { total, byDay } = estimateKm(points);

  const days = new Set<string>();
  for (const point of points) days.add(localDateKey(point.t));
  for (const stop of stops) days.add(localDateKey(stop.start));

  let start = Number.POSITIVE_INFINITY;
  let end = Number.NEGATIVE_INFINITY;
  for (const stop of stops) {
    if (stop.start < start) start = stop.start;
    if (stop.end > end) end = stop.end;
  }
  for (const point of points) {
    if (point.t < start) start = point.t;
    if (point.t > end) end = point.t;
  }

  return {
    format,
    stops,
    points: downsample(points),
    pointCount,
    kmTotal: total,
    kmByDay: byDay,
    daysTracked: days.size,
    range: Number.isFinite(start) && Number.isFinite(end) ? { start, end } : null,
  };
}
