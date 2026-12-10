import continents from "./continents.json";
import { localDateKey } from "./format";
import type { Stop } from "./types";

export type CountryStat = {
  code: string;
  name: string;
  continent: string;
  /** numero di soste */
  stops: number;
  /** giorni distinti */
  days: number;
  cities: number;
  first: number;
  last: number;
};

/** Nazioni riconosciute dalle Nazioni Unite */
export const WORLD_COUNTRY_COUNT = 195;

const CONTINENT_BY_CODE = continents as Record<string, string>;

export function continentOf(code?: string): string {
  if (!code) return "Altro";
  return CONTINENT_BY_CODE[code.toUpperCase()] ?? "Altro";
}

/** Un paese per riga, ordinato per numero di soste */
export function countryStats(stops: Stop[]): CountryStat[] {
  type Acc = {
    code: string;
    name: string;
    stops: number;
    days: Set<string>;
    cities: Set<string>;
    first: number;
    last: number;
  };

  const acc = new Map<string, Acc>();

  for (const stop of stops) {
    const name = stop.geo?.country?.trim();
    if (!name) continue;
    const code = (stop.geo?.countryCode ?? "").trim().toUpperCase();
    const key = code || `nome:${name}`;
    let entry = acc.get(key);
    if (!entry) {
      entry = { code, name, stops: 0, days: new Set(), cities: new Set(), first: stop.start, last: stop.end };
      acc.set(key, entry);
    }
    entry.stops += 1;
    entry.days.add(localDateKey(stop.start));
    entry.cities.add(`${stop.geo?.province ?? ""}|${stop.geo?.city ?? ""}`);
    entry.first = Math.min(entry.first, stop.start);
    entry.last = Math.max(entry.last, stop.end);
  }

  return [...acc.values()]
    .map((entry) => ({
      code: entry.code,
      name: entry.name,
      continent: continentOf(entry.code),
      stops: entry.stops,
      days: entry.days.size,
      cities: entry.cities.size,
      first: entry.first,
      last: entry.last,
    }))
    .sort((a, b) => b.stops - a.stops || a.name.localeCompare(b.name, "it"));
}

export function yearsLabel(first: number, last: number): string {
  const from = new Date(first).getFullYear();
  const to = new Date(last).getFullYear();
  return from === to ? String(from) : `${from}–${to}`;
}
