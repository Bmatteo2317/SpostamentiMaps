import { estimateKm } from "./parser";
import { geoKey, haversine } from "./geo";
import { localDateKey } from "./format";
import type { Dataset, ParsedPoint, Stop } from "./types";

type PlaceDef = {
  country: string;
  cc: string;
  region: string;
  province: string;
  city: string;
};

const PLACES: Record<string, PlaceDef> = {
  roma: { country: "Italia", cc: "IT", region: "Lazio", province: "Roma", city: "Roma" },
  milano: { country: "Italia", cc: "IT", region: "Lombardia", province: "Milano", city: "Milano" },
  paris: { country: "Francia", cc: "FR", region: "Île-de-France", province: "Paris", city: "Paris" },
  barcelona: {
    country: "Spagna",
    cc: "ES",
    region: "Catalogna",
    province: "Barcelonès",
    city: "Barcelona",
  },
};

/** [città, nome del luogo, lat, lon, anno, mese (1-12), giorno, ora inizio, minuto inizio, durata in minuti] */
type VisitDef = [string, string, number, number, number, number, number, number, number, number];

const VISITS: VisitDef[] = [
  ["roma", "Colosseo", 41.8902, 12.4922, 2023, 4, 7, 9, 10, 140],
  ["roma", "Trastevere", 41.8892, 12.4694, 2023, 4, 7, 12, 40, 75],
  ["roma", "Piazza Navona", 41.8992, 12.4731, 2023, 6, 18, 18, 40, 150],
  ["roma", "Musei Vaticani", 41.9065, 12.4536, 2023, 9, 2, 10, 5, 115],
  ["roma", "Villa Borghese", 41.9142, 12.4923, 2024, 1, 6, 15, 20, 80],
  ["roma", "Campo de' Fiori", 41.8955, 12.4723, 2024, 3, 23, 20, 10, 170],
  ["roma", "Stazione Termini", 41.9010, 12.5017, 2024, 7, 14, 8, 30, 90],
  ["roma", "Pantheon", 41.8986, 12.4769, 2024, 12, 8, 17, 0, 150],
  ["milano", "Duomo di Milano", 45.4642, 9.1900, 2023, 5, 12, 9, 0, 540],
  ["milano", "Navigli", 45.4515, 9.1722, 2023, 10, 21, 11, 0, 150],
  ["milano", "Brera", 45.4722, 9.1881, 2024, 2, 9, 19, 0, 195],
  ["milano", "Castello Sforzesco", 45.4703, 9.1797, 2024, 6, 1, 10, 20, 110],
  ["milano", "Fiera Milano Rho", 45.5197, 9.0784, 2024, 11, 16, 14, 0, 240],
  ["paris", "Tour Eiffel", 48.8584, 2.2945, 2023, 8, 10, 10, 0, 180],
  ["paris", "Musée du Louvre", 48.8606, 2.3376, 2023, 8, 11, 9, 30, 180],
  ["paris", "Montmartre", 48.8867, 2.3431, 2023, 8, 12, 20, 0, 120],
  ["paris", "Le Marais", 48.8575, 2.3600, 2024, 5, 4, 11, 15, 150],
  ["barcelona", "Sagrada Família", 41.4036, 2.1744, 2023, 12, 28, 12, 0, 150],
  ["barcelona", "Barceloneta", 41.3784, 2.1925, 2023, 12, 29, 17, 0, 120],
  ["barcelona", "Park Güell", 41.4145, 2.1527, 2024, 9, 21, 9, 45, 135],
];

function at(year: number, month: number, day: number, hour: number, minute: number): number {
  return new Date(year, month - 1, day, hour, minute, 0, 0).getTime();
}

function jitter(seed: number, amplitude: number): number {
  return Math.sin(seed * 12.9898) * amplitude;
}

export function buildSampleDataset(): Dataset {
  const stops: Stop[] = VISITS.map(([placeKey, label, lat, lon, y, m, d, h, min, minutes]) => {
    const place = PLACES[placeKey];
    const start = at(y, m, d, h, min);
    const end = start + minutes * 60 * 1000;
    return {
      lat,
      lon,
      start,
      end,
      name: label,
      source: "visit" as const,
      ck: geoKey(lat, lon),
      geo: {
        country: place.country,
        countryCode: place.cc,
        region: place.region,
        province: place.province,
        city: place.city,
        displayName: `${label}, ${place.city}, ${place.country}`,
        at: 0,
      },
    };
  }).sort((a, b) => a.start - b.start);

  const points: ParsedPoint[] = [];

  stops.forEach((stop, index) => {
    const duration = stop.end - stop.start;
    for (let step = 0; step < 8; step++) {
      const ratio = step / 7;
      points.push({
        lat: stop.lat + jitter(index * 10 + step, 0.0009),
        lon: stop.lon + jitter(index * 10 + step + 3, 0.0009),
        t: Math.round(stop.start + duration * ratio),
      });
    }

    const next = stops[index + 1];
    if (!next) return;
    const from = { lat: stop.lat, lon: stop.lon };
    const to = { lat: next.lat, lon: next.lon };
    const distance = haversine(from, to);
    // solo gli spostamenti tra città diverse
    if (distance < 5000) return;

    const travelEnd = next.start - 5 * 60 * 1000;
    const earliest = stop.end + 5 * 60 * 1000;
    if (travelEnd <= earliest) return;
    // durata credibile: circa 700 km/h, tra 40 minuti e 4 ore
    const travelMs = Math.min(4 * 3600 * 1000, Math.max(40 * 60 * 1000, (distance / 1000 / 700) * 3600 * 1000));
    const travelStart = Math.max(earliest, travelEnd - travelMs);
    if (travelEnd - travelStart < 10 * 60 * 1000) return;
    const legs = 14;
    for (let step = 1; step < legs; step++) {
      const ratio = step / legs;
      points.push({
        lat: from.lat + (to.lat - from.lat) * ratio,
        lon: from.lon + (to.lon - from.lon) * ratio,
        t: Math.round(travelStart + (travelEnd - travelStart) * ratio),
      });
    }
  });

  points.sort((a, b) => a.t - b.t);
  const { total, byDay } = estimateKm(points);

  const days = new Set<string>();
  for (const stop of stops) days.add(localDateKey(stop.start));
  for (const point of points) days.add(localDateKey(point.t));

  const dayKeys = Object.keys(byDay).sort();

  return {
    v: 1,
    createdAt: Date.now(),
    fileName: "dati-di-esempio.json",
    format: "Dati di esempio",
    stops,
    points,
    pointCount: points.length,
    kmTotal: total,
    kmByDay: byDay,
    daysTracked: days.size,
    range: {
      start: stops.length ? stops[0].start : 0,
      end: stops.length ? stops[stops.length - 1].end : 0,
    },
  };
}

export const SAMPLE_DAY_COUNT = new Set(VISITS.map((v) => `${v[4]}-${v[5]}-${v[6]}`)).size;
export { PLACES as SAMPLE_PLACES };
