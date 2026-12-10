import { cachePut } from "./db";
import { geoKey } from "./geo";
import type { GeoInfo } from "./types";

const NOMINATIM_URL = "https://nominatim.openstreetmap.org/reverse";
/** Nominatim: massimo 1 richiesta al secondo */
const MIN_INTERVAL_MS = 1100;
const MAX_ATTEMPTS = 3;

export type GeoTarget = { key: string; lat: number; lon: number };

type NominatimAddress = Record<string, string | undefined>;

type NominatimResponse = {
  display_name?: string;
  name?: string;
  address?: NominatimAddress;
  error?: string;
};

function pick(address: NominatimAddress, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = address[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return undefined;
}

export function mapNominatim(payload: NominatimResponse): GeoInfo {
  const address = payload.address ?? {};
  const countryCode = pick(address, ["country_code"]);
  // niente fallback su "region": per alcune città (es. Parigi) contiene un'area più ampia
  const province = pick(address, ["county", "province", "state_district"]);
  const city = pick(address, [
    "city",
    "town",
    "village",
    "municipality",
    "locality",
    "hamlet",
    "city_district",
    "suburb",
  ]);
  return {
    country: pick(address, ["country"]),
    countryCode: countryCode ? countryCode.toUpperCase() : undefined,
    region: pick(address, ["state", "region", "state_district"]),
    province,
    city: city ?? province,
    displayName: payload.display_name,
    at: Date.now(),
  };
}

async function fetchReverse(target: GeoTarget): Promise<GeoInfo> {
  const url = `${NOMINATIM_URL}?format=jsonv2&lat=${target.lat}&lon=${target.lon}&zoom=18&addressdetails=1&accept-language=it`;
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "Accept-Language": "it",
    },
  });
  if (!response.ok) {
    throw new Error(`Nominatim HTTP ${response.status}`);
  }
  const payload = (await response.json()) as NominatimResponse;
  if (payload.error) throw new Error(payload.error);
  return mapNominatim(payload);
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}

export type GeocodeOptions = {
  isPaused: () => boolean;
  signal?: AbortSignal;
  onResult: (key: string, geo: GeoInfo) => void;
  onError?: (key: string, error: unknown) => void;
  onProgress?: (done: number, total: number, cached: number) => void;
  initialDone?: number;
};

/**
 * Geocodifica in serie con coda, limite di 1 req/s, retry e pausa.
 * Ogni risposta viene salvata nella cache IndexedDB.
 */
export async function geocodeStops(targets: GeoTarget[], options: GeocodeOptions): Promise<void> {
  const total = targets.length + (options.initialDone ?? 0);
  let done = options.initialDone ?? 0;
  let lastRequest = 0;
  let consecutiveFailures = 0;

  for (const target of targets) {
    if (options.signal?.aborted) return;

    while (options.isPaused()) {
      if (options.signal?.aborted) return;
      await sleep(250, options.signal);
    }

    const wait = Math.max(0, lastRequest + MIN_INTERVAL_MS - Date.now());
    if (wait > 0) await sleep(wait, options.signal);
    if (options.signal?.aborted) return;

    let geo: GeoInfo | null = null;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        lastRequest = Date.now();
        geo = await fetchReverse(target);
        consecutiveFailures = 0;
        break;
      } catch (error) {
        consecutiveFailures += 1;
        options.onError?.(target.key, error);
        if (options.signal?.aborted) return;
        // backoff crescente, con una pausa più lunga se il servizio ci sta limitando
        const backoff = consecutiveFailures >= 3 ? 5000 : 1200 * attempt;
        await sleep(backoff, options.signal);
        if (options.signal?.aborted) return;
        while (options.isPaused()) {
          if (options.signal?.aborted) return;
          await sleep(250, options.signal);
        }
      }
    }

    if (geo) {
      await cachePut(target.key, geo);
      options.onResult(target.key, geo);
    }
    done += 1;
    options.onProgress?.(done, total, 0);
  }
}

export { geoKey };
