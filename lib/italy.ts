import type { Stop } from "./types";

export type AreaScope = "country" | "region" | "province";

const PREFIXES = [
  /^citta metropolitana di\s+/,
  /^provincia autonoma di\s+/,
  /^provincia di\s+/,
  /^provincia del\s+/,
  /^provincia della\s+/,
  /^provincia dei\s+/,
  /^libero consorzio comunale di\s+/,
  /^libero consorzio di\s+/,
];

/** Nomi di province diverse tra ISTAT e OpenStreetMap */
const ALIASES: Record<string, Record<string, string>> = {
  province: {
    "roma capitale": "roma",
    "monza e brianza": "monza e della brianza",
    "valle d aosta": "aosta",
    "bolzano bozen": "bolzano",
    sudtirol: "bolzano",
  },
  region: {
    "trentino alto adige sudtirol": "trentino alto adige",
    "valle d aosta vallee d aoste": "valle d aosta",
    "friuli venezia giulia": "friuli venezia giulia",
  },
  country: {},
};

/**
 * Chiave di confronto tra i nomi dell'export Google e i confini ISTAT:
 * niente accenti, minuscole, via i prefissi ("Provincia di …").
 */
export function areaKey(value: string, scope: AreaScope): string {
  let text = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

  for (const prefix of PREFIXES) {
    const next = text.replace(prefix, "");
    if (next !== text) {
      text = next;
      break;
    }
  }

  return ALIASES[scope]?.[text] ?? text;
}

export function isItaly(stop: Stop): boolean {
  const code = stop.geo?.countryCode?.toUpperCase();
  if (code) return code === "IT";
  return areaKey(stop.geo?.country ?? "", "country") === "italia";
}
