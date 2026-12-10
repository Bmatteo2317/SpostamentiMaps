"use client";

import { memo } from "react";
import TravelMap, { type MapPoint, type MapStop } from "./TravelMap";
import { CountryDonut, MonthBars, YearBars } from "./Charts";
import DataCard from "./DataCard";
import { Icon, type IconName } from "./icons";
import { Button, Card, CardHeader, Pill, Progress } from "./ui";
import { formatDuration, formatKm, formatNumber } from "@/lib/format";
import { sumDuration, type Counters } from "@/lib/hierarchy";
import type { Dataset, ParsedPoint, Stop } from "@/lib/types";
import type { CountryStat } from "@/lib/world";
import type { GeoProgress } from "./App";

type Props = {
  counters: Counters;
  allStops: Stop[];
  countries: CountryStat[];
  activeYear: number | "all";
  stops: Stop[];
  mapStops: MapStop[];
  points: ParsedPoint[];
  km: number;
  days: number;
  dataset: Dataset;
  periodLabel: string;
  filterActive: boolean;
  geoProgress: GeoProgress | null;
  onTogglePause: () => void;
  onRetryGeo: () => void;
  onOpenMap: () => void;
  onFile: (file: File) => void | Promise<void>;
  onReset: () => void | Promise<void>;
  busy: { label: string; ratio?: number } | null;
};

type Tone = "brand" | "sky" | "amber" | "rose" | "violet" | "emerald";

type StatDef = {
  label: string;
  value: string;
  icon: IconName;
  tone: Tone;
  hint?: string;
};

const TONES: Record<Tone, string> = {
  brand: "bg-brand-50 text-brand-700",
  sky: "bg-sky-50 text-sky-700",
  amber: "bg-amber-50 text-amber-700",
  rose: "bg-rose-50 text-rose-700",
  violet: "bg-violet-50 text-violet-700",
  emerald: "bg-emerald-50 text-emerald-700",
};

function Dashboard({
  counters,
  allStops,
  countries,
  activeYear,
  stops,
  mapStops,
  points,
  km,
  days,
  dataset,
  periodLabel,
  filterActive,
  geoProgress,
  onTogglePause,
  onRetryGeo,
  onOpenMap,
  onFile,
  onReset,
  busy,
}: Props) {
  const totalTime = sumDuration(stops);

  const stats: StatDef[] = [
    { label: "Paesi", value: formatNumber(counters.countries), icon: "globe", tone: "brand" },
    { label: "Regioni", value: formatNumber(counters.regions), icon: "map", tone: "sky" },
    { label: "Province", value: formatNumber(counters.provinces), icon: "pin", tone: "amber" },
    { label: "Città", value: formatNumber(counters.cities), icon: "pin", tone: "rose" },
    { label: "Giorni", value: formatNumber(days), icon: "clock", tone: "violet", hint: "Giorni tracciati" },
    { label: "Km circa", value: formatKm(km), icon: "arrow", tone: "emerald", hint: "Chilometri percorsi, stima" },
  ];

  const pendingGeo = geoProgress && geoProgress.total > 0 && geoProgress.done < geoProgress.total;
  const geoErrors = geoProgress?.errors ?? 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="group rounded-2xl border border-ink/[0.07] bg-white px-3.5 py-3 shadow-card transition-shadow duration-200 hover:shadow-lift"
            title={stat.hint ?? stat.label}
          >
            <div className="flex items-center gap-2">
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${TONES[stat.tone]}`}
              >
                <Icon name={stat.icon} className="h-3.5 w-3.5" />
              </span>
              <span className="truncate text-[11px] font-medium text-ink-mute">{stat.label}</span>
            </div>
            <div className="tabular mt-2.5 text-[22px] font-semibold leading-none tracking-tight text-ink">
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-[11px] text-ink-mute">
        <span className="font-medium text-ink-soft">
          {filterActive ? "Periodo selezionato" : "Tutto lo storico"}
        </span>
        <span className="text-ink/20">·</span>
        <span>{formatNumber(stops.length)} soste</span>
        <span className="text-ink/20">·</span>
        <span>{formatDuration(totalTime)} sul posto</span>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <YearBars stops={allStops} activeYear={activeYear} />
        <CountryDonut countries={countries} total={stops.length} />
      </div>

      <MonthBars stops={stops} />

      {pendingGeo || geoErrors > 0 ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[13px] font-medium text-amber-900">
              <Icon name="refresh" className="h-4 w-4" />
              Geocodifica {geoProgress?.done ?? 0}/{geoProgress?.total ?? 0}
              {geoProgress?.paused ? " · in pausa" : ""}
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={onTogglePause}>
                <Icon name={geoProgress?.paused ? "play" : "pause"} className="h-3.5 w-3.5" />
                {geoProgress?.paused ? "Riprendi" : "Pausa"}
              </Button>
              {geoErrors > 0 && !pendingGeo ? (
                <Button size="sm" variant="secondary" onClick={onRetryGeo}>
                  Riprova
                </Button>
              ) : null}
            </div>
          </div>
          <div className="mt-2.5">
            <Progress
              ratio={geoProgress && geoProgress.total ? geoProgress.done / geoProgress.total : 0}
              tone="amber"
            />
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-amber-900/80">
            Una richiesta al secondo a OpenStreetMap. Puoi usare l&apos;app mentre continua; i risultati
            restano in cache.
            {geoErrors > 0 ? ` ${geoErrors} richieste non riuscite.` : ""}
          </p>
        </div>
      ) : null}

      <Card className="overflow-hidden">
        <CardHeader
          title="Mappa delle soste"
          hint={
            filterActive
              ? `Soste nel periodo selezionato · ${periodLabel}`
              : "La dimensione del cerchio indica il tempo trascorso"
          }
          action={
            <Button size="sm" variant="ghost" onClick={onOpenMap}>
              Apri mappa
              <Icon name="arrow" className="h-3.5 w-3.5" />
            </Button>
          }
        />
        <div className="px-3 pb-3 pt-3 sm:px-4">
          {mapStops.length ? (
            <div className="relative">
              <TravelMap stops={mapStops} points={points} height={330} />
              <div className="pointer-events-none absolute bottom-2 left-2 flex flex-wrap gap-1.5">
                <span className="flex items-center gap-1.5 rounded-full bg-white/90 px-2 py-1 text-[10.5px] font-medium text-ink-soft shadow-sm backdrop-blur">
                  <span className="h-2.5 w-2.5 rounded-full bg-brand-300/70 ring-1 ring-brand-600" />
                  soste
                </span>
                <span className="flex items-center gap-1.5 rounded-full bg-white/90 px-2 py-1 text-[10.5px] font-medium text-ink-soft shadow-sm backdrop-blur">
                  <span className="h-2 w-2 rounded-full bg-brand-700/20" />
                  traccia GPS
                </span>
              </div>
            </div>
          ) : (
            <div className="flex h-[220px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-ink/15 text-center">
              <Icon name="map" className="h-6 w-6 text-ink-mute" />
              <p className="text-[13px] text-ink-soft">Nessun luogo in questo periodo</p>
              <p className="text-[11px] text-ink-mute">Prova a cambiare anno o mese</p>
            </div>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-[11px] text-ink-mute">
            <span>{formatNumber(stops.length)} soste sulla mappa</span>
            <span className="text-ink/20">·</span>
            <span>{formatNumber(points.length)} punti GPS</span>
          </div>
        </div>
      </Card>

      {stops.length === 0 ? (
        <Card className="p-4">
          <div className="flex items-start gap-3">
            <Pill tone="amber">Nessun dato</Pill>
            <p className="text-[13px] text-ink-soft">
              In questo periodo non ci sono soste registrate. Azzera il filtro per vedere tutto lo
              storico.
            </p>
          </div>
        </Card>
      ) : null}

      <DataCard dataset={dataset} onFile={onFile} onReset={onReset} busy={busy} />
    </div>
  );
}

export default memo(Dashboard);
