import { haversine } from "./geo";
import type { GeoInfo, Stop } from "./types";

export const LEVEL_KEYS = ["country", "region", "province", "city"] as const;
export type Level = (typeof LEVEL_KEYS)[number];

export const LEVEL_LABELS: Record<Level, { singular: string; plural: string }> = {
  country: { singular: "Paese", plural: "Paesi" },
  region: { singular: "Regione", plural: "Regioni" },
  province: { singular: "Provincia", plural: "Province" },
  city: { singular: "Città", plural: "Città" },
};

export const UNKNOWN = "Non specificato";

export type TreeNode = {
  id: string;
  level: Level;
  label: string;
  visits: number;
  durationMs: number;
  lat: number;
  lon: number;
  cc?: string;
  children: TreeNode[];
  stops: Stop[];
};

export type Counters = {
  countries: number;
  regions: number;
  provinces: number;
  cities: number;
};

function labelsFor(geo: GeoInfo | undefined): [string, string, string, string] {
  if (!geo) return [UNKNOWN, UNKNOWN, UNKNOWN, UNKNOWN];
  const country = geo.country?.trim() || UNKNOWN;
  const region = geo.region?.trim() || country;
  const province = geo.province?.trim() || region;
  const city = geo.city?.trim() || province;
  return [country, region, province, city];
}

type Accumulator = {
  level: Level;
  label: string;
  id: string;
  visits: number;
  durationMs: number;
  latSum: number;
  lonSum: number;
  cc?: string;
  children: Map<string, Accumulator>;
  stops: Stop[];
};

function emptyAcc(level: Level, label: string, id: string): Accumulator {
  return {
    level,
    label,
    id,
    visits: 0,
    durationMs: 0,
    latSum: 0,
    lonSum: 0,
    children: new Map(),
    stops: [],
  };
}

function finalize(acc: Accumulator): TreeNode {
  return {
    id: acc.id,
    level: acc.level,
    label: acc.label,
    visits: acc.visits,
    durationMs: acc.durationMs,
    lat: acc.visits ? acc.latSum / acc.visits : 0,
    lon: acc.visits ? acc.lonSum / acc.visits : 0,
    cc: acc.cc,
    children: [...acc.children.values()]
      .map(finalize)
      .sort((a, b) => b.visits - a.visits || a.label.localeCompare(b.label, "it")),
    stops: acc.stops,
  };
}

/** Costruisce l'albero Paese → Regione → Provincia → Città */
export function buildTree(stops: Stop[]): TreeNode[] {
  const roots = new Map<string, Accumulator>();

  for (const stop of stops) {
    const labels = labelsFor(stop.geo);
    const duration = Math.max(0, stop.end - stop.start);
    let level = roots;
    let parentId = "";
    let leaf: Accumulator | undefined;

    labels.forEach((label, index) => {
      const levelName = LEVEL_KEYS[index];
      const id = `${parentId}/${levelName}:${label}`;
      let node = level.get(id);
      if (!node) {
        node = emptyAcc(levelName, label, id);
        if (levelName === "country") node.cc = stop.geo?.countryCode;
        level.set(id, node);
      }
      node.visits += 1;
      node.durationMs += duration;
      node.latSum += stop.lat;
      node.lonSum += stop.lon;
      parentId = id;
      leaf = node;
      level = node.children;
    });

    leaf?.stops.push(stop);
  }

  return [...roots.values()]
    .map(finalize)
    .sort((a, b) => b.visits - a.visits || a.label.localeCompare(b.label, "it"));
}

export function countLevels(tree: TreeNode[]): Counters {
  const counters: Counters = { countries: 0, regions: 0, provinces: 0, cities: 0 };
  const walk = (nodes: TreeNode[]) => {
    for (const node of nodes) {
      if (node.label !== UNKNOWN) {
        if (node.level === "country") counters.countries += 1;
        if (node.level === "region") counters.regions += 1;
        if (node.level === "province") counters.provinces += 1;
        if (node.level === "city") counters.cities += 1;
      }
      walk(node.children);
    }
  };
  walk(tree);
  return counters;
}

export function filterStops(stops: Stop[], start: number, end: number): Stop[] {
  return stops.filter((stop) => stop.start < end && stop.end >= start);
}

export function sumDuration(stops: Stop[]): number {
  return stops.reduce((total, stop) => total + Math.max(0, stop.end - stop.start), 0);
}

export function kmForDays(kmByDay: Record<string, number>, start: number, end: number): number {
  let total = 0;
  for (const [day, km] of Object.entries(kmByDay)) {
    const time = new Date(`${day}T12:00:00`).getTime();
    if (time >= start && time < end) total += km;
  }
  return total;
}

export function findCityNode(tree: TreeNode[], id: string): TreeNode | null {
  for (const country of tree) {
    for (const region of country.children) {
      for (const province of region.children) {
        for (const city of province.children) {
          if (city.id === id) return city;
        }
      }
    }
  }
  return null;
}

/** Centro e zoom ragionevoli per un insieme di soste */
export function centerOf(stops: { lat: number; lon: number }[]): { lat: number; lon: number; radiusKm: number } {
  if (!stops.length) return { lat: 42.5, lon: 12.5, radiusKm: 1000 };
  const lat = stops.reduce((sum, s) => sum + s.lat, 0) / stops.length;
  const lon = stops.reduce((sum, s) => sum + s.lon, 0) / stops.length;
  let radius = 0;
  for (const stop of stops) radius = Math.max(radius, haversine({ lat, lon }, stop));
  return { lat, lon, radiusKm: radius / 1000 };
}

export function zoomForRadius(radiusKm: number): number {
  if (radiusKm < 1) return 15;
  if (radiusKm < 3) return 14;
  if (radiusKm < 8) return 13;
  if (radiusKm < 20) return 12;
  if (radiusKm < 60) return 10;
  if (radiusKm < 150) return 9;
  if (radiusKm < 400) return 7;
  if (radiusKm < 1200) return 5;
  return 3;
}
