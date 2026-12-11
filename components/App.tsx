"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Dashboard from "./Dashboard";
import Luoghi from "./Luoghi";
import TravelMap from "./TravelMap";
import UploadScreen from "./UploadScreen";
import FilterBar from "./FilterBar";
import Mondo from "./Mondo";
import Passport from "./Passport";
import Italia from "./Italia";
import Report from "./Report";
import { Icon, type IconName } from "./icons";
import { Button, Pill } from "./ui";
import { cacheGetMany, clearAllData, loadDataset, saveDataset } from "@/lib/db";
import { geoKey } from "@/lib/geo";
import { geocodeStops, type GeoTarget } from "@/lib/geocode";
import { buildTree, centerOf, countLevels, filterStops, kmForDays, zoomForRadius } from "@/lib/hierarchy";
import { MONTHS, localDateKey, rangeForFilter, yearsInRange, formatDate } from "@/lib/format";
import { parseTimeline } from "@/lib/parser";
import { buildSampleDataset } from "@/lib/sample";
import { countryStats } from "@/lib/world";
import type { Dataset, GeoInfo, ParsedPoint, ParseResult, Stop } from "@/lib/types";

export type Tab = "dashboard" | "mondo" | "passaporto" | "italia" | "luoghi" | "mappa";

export type GeoProgress = {
  done: number;
  total: number;
  running: boolean;
  paused: boolean;
  errors: number;
};

export type Focus = { lat: number; lon: number; zoom: number } | null;

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: "dashboard", label: "Panoramica", icon: "grid" },
  { id: "mondo", label: "Mondo", icon: "globe" },
  { id: "passaporto", label: "Passaporto", icon: "passport" },
  { id: "italia", label: "Italia", icon: "flag" },
  { id: "luoghi", label: "Luoghi", icon: "list" },
  { id: "mappa", label: "Mappa", icon: "map" },
];

const TAB_TITLES: Record<Tab, string> = {
  dashboard: "Panoramica",
  mondo: "Mondo",
  passaporto: "Passaporto",
  italia: "Italia",
  luoghi: "Luoghi",
  mappa: "Mappa",
};

function uniqueTargets(stops: Stop[]): GeoTarget[] {
  const seen = new Set<string>();
  const targets: GeoTarget[] = [];
  for (const stop of stops) {
    // i luoghi che hanno già un nome non vanno interrogati di nuovo
    if (stop.geo || !stop.ck || seen.has(stop.ck)) continue;
    seen.add(stop.ck);
    targets.push({ key: stop.ck, lat: stop.lat, lon: stop.lon });
  }
  return targets;
}

function toDataset(result: ParseResult, fileName: string): Dataset {
  const stops: Stop[] = result.stops.map((stop) => ({
    ...stop,
    ck: geoKey(stop.lat, stop.lon),
  }));
  return {
    v: 1,
    createdAt: Date.now(),
    fileName,
    format: result.format,
    stops,
    points: result.points,
    pointCount: result.pointCount,
    kmTotal: result.kmTotal,
    kmByDay: result.kmByDay,
    daysTracked: result.daysTracked,
    range: result.range,
  };
}

async function readFileText(file: File, onProgress: (ratio: number) => void): Promise<string> {
  if (typeof file.stream !== "function") {
    const text = await file.text();
    onProgress(1);
    return text;
  }
  const reader = file.stream().getReader();
  const decoder = new TextDecoder("utf-8");
  let text = "";
  let read = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      read += value.byteLength;
      text += decoder.decode(value, { stream: true });
      onProgress(file.size ? Math.min(1, read / file.size) : 0);
    }
  }
  text += decoder.decode();
  onProgress(1);
  return text;
}

function parseInWorker(text: string, onPhase: (label: string) => void): Promise<ParseResult> {
  return new Promise((resolve, reject) => {
    let worker: Worker | null = null;
    try {
      worker = new Worker(new URL("../workers/parse.worker.ts", import.meta.url), { type: "module" });
    } catch {
      worker = null;
    }

    if (!worker) {
      try {
        resolve(parseTimeline(JSON.parse(text)));
      } catch (error) {
        reject(error);
      }
      return;
    }

    const failSafe = (error: unknown) => {
      worker?.terminate();
      try {
        resolve(parseTimeline(JSON.parse(text)));
      } catch {
        reject(error instanceof Error ? error : new Error("Analisi del file non riuscita"));
      }
    };

    worker.onmessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; result?: ParseResult; message?: string; label?: string };
      if (data.type === "progress") {
        onPhase(data.label ?? "Analisi dei dati…");
      } else if (data.type === "done" && data.result) {
        worker?.terminate();
        resolve(data.result);
      } else if (data.type === "error") {
        worker?.terminate();
        reject(new Error(data.message ?? "Analisi del file non riuscita"));
      }
    };
    worker.onerror = (event) => failSafe(new Error(event.message || "Errore nel worker di analisi"));
    worker.postMessage({ type: "parse", text });
  });
}

export default function App() {
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [booted, setBooted] = useState(false);
  const [tab, setTab] = useState<Tab>("dashboard");
  const [year, setYear] = useState<number | "all">("all");
  const [month, setMonth] = useState<number | "all">("all");
  const [focus, setFocus] = useState<Focus>(null);
  const [busy, setBusy] = useState<{ label: string; ratio?: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [geoProgress, setGeoProgress] = useState<GeoProgress | null>(null);
  const [printing, setPrinting] = useState(false);
  const [reportReady, setReportReady] = useState(false);

  // il filtro risponde subito; il ricalcolo pesante arriva subito dopo
  const deferredYear = useDeferredValue(year);
  const deferredMonth = useDeferredValue(month);
  const filterPending = deferredYear !== year || deferredMonth !== month;

  const datasetRef = useRef<Dataset | null>(null);
  const geoMapRef = useRef(new Map<string, GeoInfo>());
  const pausedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const flushTickRef = useRef(0);

  const flushGeo = useCallback((persist = false) => {
    const base = datasetRef.current;
    if (!base) return;
    let changed = false;
    const stops = base.stops.map((stop) => {
      const geo = geoMapRef.current.get(stop.ck);
      if (!geo || stop.geo === geo) return stop;
      changed = true;
      return { ...stop, geo };
    });
    if (!changed) return;
    const next: Dataset = { ...base, stops };
    datasetRef.current = next;
    setDataset(next);
    if (persist) void saveDataset(next);
  }, []);

  const startGeocoding = useCallback(
    async (base: Dataset, targets: GeoTarget[]) => {
      if (!targets.length) {
        setGeoProgress(null);
        return;
      }
      const cached = await cacheGetMany(targets.map((target) => target.key));
      cached.forEach((geo, key) => geoMapRef.current.set(key, geo));
      if (cached.size) flushGeo(true);

      const pending = targets.filter((target) => !cached.has(target.key));
      setGeoProgress({
        done: cached.size,
        total: targets.length,
        running: pending.length > 0,
        paused: false,
        errors: 0,
      });
      if (!pending.length) return;

      pausedRef.current = false;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      await geocodeStops(pending, {
        initialDone: cached.size,
        signal: controller.signal,
        isPaused: () => pausedRef.current,
        onResult: (key, geo) => {
          geoMapRef.current.set(key, geo);
          flushTickRef.current += 1;
          if (flushTickRef.current % 4 === 0) flushGeo(false);
        },
        onError: () => {
          setGeoProgress((current) => (current ? { ...current, errors: current.errors + 1 } : current));
        },
        onProgress: (done, total) => {
          setGeoProgress((current) => ({
            done,
            total,
            running: !pausedRef.current,
            paused: pausedRef.current,
            errors: current?.errors ?? 0,
          }));
        },
      });

      if (!controller.signal.aborted) {
        flushGeo(true);
        setGeoProgress((current) =>
          current ? { ...current, running: false, paused: false } : current,
        );
      }
    },
    [flushGeo],
  );

  // ripristina il dataset salvato
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const saved = await loadDataset<Dataset>();
      if (!cancelled && saved && Array.isArray(saved.stops) && saved.stops.length) {
        datasetRef.current = saved;
        setDataset(saved);
        void startGeocoding(saved, uniqueTargets(saved.stops));
      }
      if (!cancelled) setBooted(true);
    })();
    return () => {
      cancelled = true;
      abortRef.current?.abort();
    };
  }, [startGeocoding]);

  const handleFile = useCallback(
    async (file: File) => {
      setError(null);
      abortRef.current?.abort();
      try {
        setBusy({ label: "Lettura del file…", ratio: 0 });
        const text = await readFileText(file, (ratio) => setBusy({ label: "Lettura del file…", ratio }));
        if (!text.trim()) throw new Error("Il file è vuoto.");
        setBusy({ label: "Analisi dei dati…" });
        const result = await parseInWorker(text, (label) => setBusy({ label }));
        if (!result.stops.length) {
          throw new Error(
            "In questo file non ci sono soste. Serve location-history.json (oppure Records.json): Settings.json e Timeline Edits.json da soli non bastano.",
          );
        }
        const next = toDataset(result, file.name);
        datasetRef.current = next;
        geoMapRef.current.clear();
        setDataset(next);
        setYear("all");
        setMonth("all");
        setFocus(null);
        setTab("dashboard");
        setBusy(null);
        await saveDataset(next);
        void startGeocoding(next, uniqueTargets(next.stops));
      } catch (caught) {
        setBusy(null);
        setError(caught instanceof Error ? caught.message : "Errore inatteso durante la lettura del file.");
      }
    },
    [startGeocoding],
  );

  const handleSample = useCallback(async () => {
    setError(null);
    abortRef.current?.abort();
    const sample = buildSampleDataset();
    datasetRef.current = sample;
    setDataset(sample);
    setGeoProgress(null);
    setYear("all");
    setMonth("all");
    setFocus(null);
    setTab("dashboard");
    await saveDataset(sample);
  }, []);

  const handleReset = useCallback(async () => {
    abortRef.current?.abort();
    geoMapRef.current.clear();
    datasetRef.current = null;
    setDataset(null);
    setGeoProgress(null);
    setBusy(null);
    setError(null);
    setYear("all");
    setMonth("all");
    setFocus(null);
    setTab("dashboard");
    await clearAllData();
  }, []);

  const togglePause = useCallback(() => {
    const next = !pausedRef.current;
    pausedRef.current = next;
    setGeoProgress((current) => (current ? { ...current, paused: next, running: !next } : current));
  }, []);

  const startExport = useCallback(() => {
    setReportReady(false);
    setPrinting(true);
  }, []);

  const handleReportReady = useCallback(() => setReportReady(true), []);

  // stampo solo quando il foglio è disegnato: il browser apre "Salva come PDF"
  useEffect(() => {
    if (!printing || !reportReady) return;
    const done = () => {
      setPrinting(false);
      setReportReady(false);
    };
    const timer = window.setTimeout(() => window.print(), 80);
    window.addEventListener("afterprint", done);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", done);
    };
  }, [printing, reportReady]);

  const retryGeocoding = useCallback(() => {
    if (!datasetRef.current) return;
    const missing = uniqueTargets(datasetRef.current.stops.filter((stop) => !stop.geo));
    if (!missing.length) {
      setGeoProgress(null);
      return;
    }
    void startGeocoding(datasetRef.current, missing);
  }, [startGeocoding]);

  /* ----------------------------- dati derivati ---------------------------- */

  const filterRange = useMemo(
    () => rangeForFilter(deferredYear, deferredMonth),
    [deferredYear, deferredMonth],
  );

  const filteredStops = useMemo(
    () => (dataset ? filterStops(dataset.stops, filterRange.start, filterRange.end) : []),
    [dataset, filterRange.start, filterRange.end],
  );

  const filteredPoints = useMemo<ParsedPoint[]>(
    () =>
      dataset
        ? dataset.points.filter((point) => point.t >= filterRange.start && point.t < filterRange.end)
        : [],
    [dataset, filterRange.start, filterRange.end],
  );

  const tree = useMemo(() => buildTree(filteredStops), [filteredStops]);
  const counters = useMemo(() => countLevels(tree), [tree]);
  const countries = useMemo(() => countryStats(filteredStops), [filteredStops]);
  const totalCounters = useMemo(
    () => (dataset ? countLevels(buildTree(dataset.stops)) : { countries: 0, regions: 0, provinces: 0, cities: 0 }),
    [dataset],
  );

  const km = useMemo(
    () => (dataset ? kmForDays(dataset.kmByDay, filterRange.start, filterRange.end) : 0),
    [dataset, filterRange.start, filterRange.end],
  );

  const daysTracked = useMemo(() => {
    const days = new Set<string>();
    for (const stop of filteredStops) days.add(localDateKey(stop.start));
    for (const point of filteredPoints) days.add(localDateKey(point.t));
    return days.size;
  }, [filteredStops, filteredPoints]);

  const years = useMemo(() => (dataset?.range ? yearsInRange(dataset.range) : []), [dataset]);
  const filterActive = year !== "all";

  const filterLabel = useMemo(() => {
    if (year === "all") return "Tutti gli anni";
    if (month === "all") return String(year);
    return `${MONTHS[month]} ${year}`;
  }, [year, month]);

  const mapStops = useMemo(
    () =>
      filteredStops.map((stop) => ({
        lat: stop.lat,
        lon: stop.lon,
        start: stop.start,
        end: stop.end,
        label: stop.geo?.city ?? stop.name ?? "Luogo",
        meta: stop.geo
          ? [stop.geo.province, stop.geo.region].filter(Boolean).join(" · ")
          : undefined,
      })),
    [filteredStops],
  );

  const openMapForCity = useCallback(
    (stops: Stop[]) => {
      const { lat, lon, radiusKm } = centerOf(stops);
      setFocus({ lat, lon, zoom: zoomForRadius(radiusKm) });
      setTab("mappa");
    },
    [],
  );

  const openMap = useCallback(() => setTab("mappa"), []);

  const periodLabel = useMemo(() => {
    if (!dataset?.range) return "";
    return `${formatDate(dataset.range.start)} – ${formatDate(dataset.range.end)}`;
  }, [dataset]);

  /* -------------------------------- render -------------------------------- */

  if (!booted) {
    return (
      <div className="mx-auto w-full max-w-6xl px-4 py-6 md:px-6">
        <div className="flex items-center gap-2.5">
          <span className="h-9 w-9 animate-pulse rounded-xl bg-ink/10" />
          <div className="space-y-1.5">
            <div className="h-3 w-20 animate-pulse rounded bg-ink/10" />
            <div className="h-2.5 w-28 animate-pulse rounded bg-ink/[0.07]" />
          </div>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="h-[74px] animate-pulse rounded-2xl bg-white shadow-card" />
          ))}
        </div>
        <div className="mt-4 h-[330px] animate-pulse rounded-2xl bg-white shadow-card" />
      </div>
    );
  }

  if (!dataset) {
    return (
      <>
        <UploadScreen onFile={handleFile} onSample={handleSample} busy={busy} error={error} />
        {busy ? <BusyToast label={busy.label} ratio={busy.ratio} /> : null}
      </>
    );
  }

  return (
    <>
    <div className="app-shell mx-auto w-full max-w-6xl md:flex md:gap-6 md:px-6 md:py-6">
      <aside className="hidden w-52 shrink-0 md:block">
        <div className="sticky top-6 flex flex-col gap-6">
          <div className="flex items-center gap-2.5 px-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white">
              <Icon name="globe" className="h-5 w-5" />
            </span>
            <div className="leading-tight">
              <div className="text-sm font-semibold">Timeline</div>
              <div className="text-[11px] text-ink-mute">I viaggi di Matteo</div>
            </div>
          </div>

          <nav className="flex flex-col gap-1">
            {TABS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => setTab(entry.id)}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                  tab === entry.id
                    ? "bg-white text-ink shadow-card"
                    : "text-ink-soft hover:bg-white/60 hover:text-ink"
                }`}
              >
                <Icon name={entry.icon} className="h-[18px] w-[18px]" />
                {entry.label}
              </button>
            ))}
          </nav>

          <div className="rounded-2xl border border-ink/[0.07] bg-white/70 p-3">
            <div className="text-[11px] uppercase tracking-wide text-ink-mute">Nel periodo</div>
            <div className="mt-2 space-y-1.5 text-[13px] text-ink-soft">
              <SideStat label="Paesi" value={counters.countries} />
              <SideStat label="Regioni" value={counters.regions} />
              <SideStat label="Province" value={counters.provinces} />
              <SideStat label="Città" value={counters.cities} />
            </div>
            {totalCounters.countries > 0 ? (
              <div className="mt-3 border-t border-ink/[0.07] pt-2 text-[11px] text-ink-mute">
                Totale storico: {totalCounters.countries} paesi · {totalCounters.cities} città
              </div>
            ) : null}
          </div>

          <div className="px-2 text-[11px] leading-relaxed text-ink-mute">
            <div className="font-medium text-ink-soft">{dataset.fileName}</div>
            <div>{dataset.format}</div>
            <div className="mt-1">{dataset.stops.length} soste</div>
          </div>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 pb-28 pt-4 md:px-0 md:pb-10 md:pt-0">
        <header className="sticky top-0 z-30 -mx-4 mb-4 flex items-center justify-between gap-3 border-b border-ink/[0.06] bg-sand/85 px-4 py-2.5 backdrop-blur-md md:static md:mx-0 md:mb-5 md:border-0 md:bg-transparent md:px-0 md:py-0 md:backdrop-blur-none">
          <div className="flex items-center gap-2.5 md:hidden">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white">
              <Icon name="globe" className="h-5 w-5" />
            </span>
            <div className="leading-tight">
              <div className="text-sm font-semibold">Timeline</div>
              <div className="text-[11px] text-ink-mute">I viaggi di Matteo</div>
            </div>
          </div>
          <div className="hidden md:block">
            <h1 className="text-xl font-semibold tracking-tight">{TAB_TITLES[tab]}</h1>
            <p className="text-[13px] text-ink-mute">{periodLabel}</p>
          </div>
          <div className="flex items-center gap-2">
            <Pill tone="brand" className="hidden sm:inline-flex md:hidden">
              <Icon name="pin" className="h-3 w-3" />
              {counters.countries} paesi · {counters.cities} città
            </Pill>
            <Button
              size="sm"
              variant="secondary"
              onClick={startExport}
              className="shrink-0"
              title="Riepilogo dei viaggi, da salvare come PDF"
            >
              <Icon name="print" className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Esporta PDF</span>
              <span className="sm:hidden">PDF</span>
            </Button>
          </div>
        </header>

        <div className="mb-4 md:mb-5">
          <FilterBar
            years={years}
            year={year}
            month={month}
            onYear={(value) => {
              setYear(value);
              setMonth("all");
            }}
            onMonth={setMonth}
            active={filterActive}
            onReset={() => {
              setYear("all");
              setMonth("all");
            }}
          />
        </div>

        {error ? (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-800">
            {error}
          </div>
        ) : null}

        <div
          className={`transition-opacity duration-150 ${filterPending ? "opacity-60" : "opacity-100"}`}
        >
          <div hidden={tab !== "dashboard"}>
            <Dashboard
              counters={counters}
              allStops={dataset.stops}
              countries={countries}
              activeYear={deferredYear}
              stops={filteredStops}
              mapStops={mapStops}
              points={filteredPoints}
              km={km}
              days={daysTracked}
              dataset={dataset}
              periodLabel={periodLabel}
              filterActive={filterActive}
              geoProgress={geoProgress}
              onTogglePause={togglePause}
              onRetryGeo={retryGeocoding}
              onOpenMap={openMap}
              onFile={handleFile}
              onReset={handleReset}
              busy={busy}
            />
          </div>

          <div hidden={tab !== "mondo"}>
            <Mondo countries={countries} tree={tree} onOpenMap={openMapForCity} />
          </div>

          <div hidden={tab !== "passaporto"}>
            <Passport countries={countries} />
          </div>

          <div hidden={tab !== "italia"}>
            <Italia tree={tree} onOpenMap={openMapForCity} />
          </div>

          <div hidden={tab !== "luoghi"}>
            <Luoghi tree={tree} stops={filteredStops} filterActive={filterActive} onOpenMap={openMapForCity} />
          </div>

          <div hidden={tab !== "mappa"} className="space-y-3">
            <div className="rounded-2xl border border-ink/[0.07] bg-white p-3 shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-mute">
                  <span className="flex items-center gap-1.5 whitespace-nowrap">
                    <span className="h-2.5 w-2.5 rounded-full bg-brand-300/70 ring-1 ring-brand-600" />
                    soste
                  </span>
                  <span className="flex items-center gap-1.5 whitespace-nowrap">
                    <span className="h-2 w-2 rounded-full bg-brand-700/20" />
                    traccia GPS
                  </span>
                  <span className="hidden whitespace-nowrap sm:inline">dimensione = tempo trascorso</span>
                </div>
                <div className="text-[11px] text-ink-mute">
                  {filteredStops.length} soste · {filteredPoints.length} punti
                </div>
              </div>
            </div>
            <TravelMap
              stops={mapStops}
              points={filteredPoints}
              focus={focus}
              height="clamp(340px, calc(100dvh - 260px), 820px)"
              className="rounded-2xl shadow-card"
              interactive
            />
          </div>
        </div>

        {busy ? <BusyToast label={busy.label} ratio={busy.ratio} /> : null}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-ink/10 bg-white/95 backdrop-blur md:hidden">
        <div className="safe-bottom mx-auto grid max-w-lg grid-cols-6 px-1 pt-1">
          {TABS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => setTab(entry.id)}
              aria-current={tab === entry.id ? "page" : undefined}
              className={`flex min-w-0 flex-col items-center gap-0.5 rounded-xl px-0.5 py-1.5 text-[9.5px] font-medium leading-none transition-colors duration-150 ${
                tab === entry.id ? "bg-brand-50 text-brand-700" : "text-ink-mute hover:text-ink-soft"
              }`}
            >
              <Icon
                name={entry.icon}
                className={`h-[18px] w-[18px] ${tab === entry.id ? "stroke-[2]" : ""}`}
              />
              <span className="w-full truncate text-center">{entry.label}</span>
            </button>
          ))}
        </div>
      </nav>
    </div>
      {printing ? (
        <Report
          countries={countries}
          tree={tree}
          counters={counters}
          stops={filteredStops}
          km={km}
          days={daysTracked}
          periodLabel={periodLabel}
          filterLabel={filterLabel}
          fileName={dataset.fileName}
          onReady={handleReportReady}
        />
      ) : null}
    </>
  );
}

function SideStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-baseline justify-between">
      <span>{label}</span>
      <span className="tabular text-sm font-semibold text-ink">{value}</span>
    </div>
  );
}

function BusyToast({ label, ratio }: { label: string; ratio?: number }) {
  return (
    <div className="fixed inset-x-3 bottom-20 z-50 mx-auto max-w-md rounded-2xl border border-ink/10 bg-white p-4 shadow-xl md:bottom-6">
      <div className="flex items-center gap-2 text-[13px] font-medium text-ink">
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
        {label}
      </div>
      {typeof ratio === "number" ? (
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-ink/10">
          <div
            className="h-full rounded-full bg-brand-500 transition-[width]"
            style={{ width: `${Math.round(ratio * 100)}%` }}
          />
        </div>
      ) : null}
    </div>
  );
}
