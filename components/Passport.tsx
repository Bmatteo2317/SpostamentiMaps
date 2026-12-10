"use client";

import { memo, useMemo } from "react";
import { Flag } from "./Flag";
import { Icon } from "./icons";
import { Card, CardHeader } from "./ui";
import { formatNumber } from "@/lib/format";
import { WORLD_COUNTRY_COUNT, yearsLabel, type CountryStat } from "@/lib/world";

const TONES: Record<string, string> = {
  Europa: "#126c60",
  "America del Nord": "#b45309",
  "America del Sud": "#b91c1c",
  Asia: "#7c3aed",
  Africa: "#be123c",
  Oceania: "#0369a1",
  Altro: "#475467",
};

const ORDER = ["Europa", "America del Nord", "America del Sud", "Asia", "Africa", "Oceania", "Altro"];

function tilt(seed: string): number {
  let hash = 0;
  for (let index = 0; index < seed.length; index++) hash = (hash * 31 + seed.charCodeAt(index)) % 1000;
  return (hash % 17) / 10 - 0.8;
}

function Passport({ countries }: { countries: CountryStat[] }) {
  const groups = useMemo(() => {
    const map = new Map<string, CountryStat[]>();
    for (const country of countries) {
      const list = map.get(country.continent) ?? [];
      list.push(country);
      map.set(country.continent, list);
    }
    return ORDER.filter((name) => map.has(name)).map((name) => ({
      continent: name,
      countries: (map.get(name) ?? []).sort((a, b) => a.name.localeCompare(b.name, "it")),
    }));
  }, [countries]);

  const cities = useMemo(() => countries.reduce((sum, country) => sum + country.cities, 0), [countries]);
  const firstYear = countries.length ? new Date(Math.min(...countries.map((c) => c.first))).getFullYear() : null;
  const lastYear = countries.length ? new Date(Math.max(...countries.map((c) => c.last))).getFullYear() : null;

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#0b2f2b] via-[#0e423c] to-[#071b19] p-5 text-white shadow-card sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-[10px] font-medium uppercase tracking-[0.28em] text-amber-300/80">
              Passaporto dei viaggi
            </div>
            <div className="mt-2 text-[26px] font-semibold leading-none tracking-tight">Matteo</div>
            <div className="mt-1 text-[11px] text-white/55">Timeline · Google Maps</div>
          </div>
          <Crest className="h-16 w-16 shrink-0 text-amber-300/85" />
        </div>

        <div className="mt-6 grid grid-cols-4 divide-x divide-white/10 text-center">
          <CoverStat label={countries.length === 1 ? "Nazione" : "Nazioni"} value={String(countries.length)} />
          <CoverStat label={groups.length === 1 ? "Continente" : "Continenti"} value={String(groups.length)} />
          <CoverStat label="Città" value={formatNumber(cities)} />
          <CoverStat
            compact
            label={firstYear && lastYear && firstYear !== lastYear ? "Anni" : "Anno"}
            value={firstYear && lastYear ? (firstYear === lastYear ? String(firstYear) : `${firstYear}–${lastYear}`) : "—"}
          />
        </div>

        <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/10 pt-3">
          <span className="truncate font-mono text-[10px] tracking-[0.18em] text-white/40">
            P&lt;ITA MATTEO&lt;&lt;VIAGGI&lt;&lt;&lt;&lt;&lt;&lt;
          </span>
          <span className="shrink-0 text-[10px] text-white/40">
            {countries.length} / {WORLD_COUNTRY_COUNT} paesi
          </span>
        </div>
      </div>

      <Card>
        <CardHeader
          title="Timbri"
          hint={
            countries.length
              ? "Un timbro per ogni nazione visitata, con la sua bandiera"
              : "Carica i dati per riempire il passaporto"
          }
        />
        <div className="space-y-4 px-3 pb-4 pt-3 sm:px-4">
          {groups.length ? (
            groups.map((group) => (
              <section key={group.continent}>
                <h3 className="mb-2 flex items-center gap-2 px-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-ink-mute">
                  <span className="h-2 w-2 rounded-full" style={{ background: TONES[group.continent] }} />
                  {group.continent}
                  <span className="text-ink/25">·</span>
                  {group.countries.length}
                </h3>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {group.countries.map((country) => (
                    <Stamp key={country.code || country.name} country={country} />
                  ))}
                </div>
              </section>
            ))
          ) : (
            <div className="py-10 text-center">
              <Icon name="passport" className="mx-auto h-7 w-7 text-ink-mute" />
              <p className="mt-2 text-[13px] text-ink-soft">Nessuna nazione nel periodo scelto</p>
              <p className="mt-1 text-[11px] text-ink-mute">Azzera il filtro per vedere tutto lo storico</p>
            </div>
          )}
        </div>
      </Card>

      <p className="px-1 text-[10.5px] leading-relaxed text-ink-mute">
        Le bandiere sono incluse nell&apos;app: nessuna richiesta a servizi esterni. Le nazioni arrivano dai nomi
        dei luoghi della Timeline.
      </p>
    </div>
  );
}

function Stamp({ country }: { country: CountryStat }) {
  const accent = TONES[country.continent] ?? TONES.Altro;
  const angle = tilt(country.code || country.name);

  return (
    <div
      className="relative overflow-hidden rounded-xl border-2 border-dashed bg-white px-3 py-2.5"
      style={{ borderColor: accent, transform: `rotate(${angle.toFixed(2)}deg)` }}
    >
      <span
        className="pointer-events-none absolute -bottom-5 -right-1 text-[56px] font-black leading-none"
        style={{ color: accent, opacity: 0.05 }}
        aria-hidden="true"
      >
        {country.code || "•"}
      </span>

      <div className="flex items-center gap-2">
        <Flag code={country.code} className="h-5 w-7 shrink-0" />
        <span className="text-[9.5px] font-bold uppercase tracking-[0.18em]" style={{ color: accent }}>
          {country.code || "N/D"}
        </span>
      </div>

      <div className="mt-2 text-[12.5px] font-semibold leading-tight text-ink">{country.name}</div>
      <div className="mt-1 text-[10px] text-ink-mute">
        {country.stops} soste · {country.cities} città
      </div>
      <div className="tabular mt-0.5 text-[10px] font-medium text-ink-soft">
        {yearsLabel(country.first, country.last)}
      </div>
    </div>
  );
}

function CoverStat({ label, value, compact = false }: { label: string; value: string; compact?: boolean }) {
  return (
    <div className="px-1">
      <div
        className={`tabular whitespace-nowrap font-semibold leading-none ${
          compact ? "text-[11.5px] tracking-tight" : "text-[17px]"
        }`}
      >
        {value}
      </div>
      <div className="mt-1 text-[9.5px] uppercase tracking-[0.1em] text-white/50">{label}</div>
    </div>
  );
}

function Crest({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <path
        d="M32 5 9 12v17c0 13.5 9.4 23.6 23 27 13.6-3.4 23-13.5 23-27V12L32 5Z"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <circle cx="32" cy="28" r="9.5" stroke="currentColor" strokeWidth="1.4" />
      <path d="M22.5 28h19M32 18.5c3 3 4.6 6.2 4.6 9.5s-1.6 6.5-4.6 9.5c-3-3-4.6-6.2-4.6-9.5s1.6-6.5 4.6-9.5Z" stroke="currentColor" strokeWidth="1.1" />
      <path d="M32 42v7M27 46h10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export default memo(Passport);
