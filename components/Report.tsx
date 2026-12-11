"use client";

import { useMemo } from "react";
import WorldSvg from "./WorldSvg";
import { formatDate, formatKm, formatNumber, localDateKey } from "@/lib/format";
import { sumDuration, type Counters, type TreeNode } from "@/lib/hierarchy";
import { yearsLabel, type CountryStat } from "@/lib/world";
import type { Stop } from "@/lib/types";

type Props = {
  countries: CountryStat[];
  tree: TreeNode[];
  counters: Counters;
  stops: Stop[];
  km: number;
  days: number;
  periodLabel: string;
  filterLabel: string;
  fileName: string;
  onReady: () => void;
};

/** giorni distinti di un nodo e dei suoi figli: solo le città tengono le soste */
function daysOf(node: TreeNode): number {
  const days = new Set<string>();
  const walk = (current: TreeNode) => {
    for (const stop of current.stops) days.add(localDateKey(stop.start));
    for (const child of current.children) walk(child);
  };
  walk(node);
  return days.size;
}

function Bar({ value, max }: { value: number; max: number }) {
  return (
    <div className="mt-[3px] h-[3px] w-full max-w-[110px] overflow-hidden rounded-full bg-[#e8ece9]">
      <div
        className="h-full rounded-full bg-[#187669]"
        style={{ width: `${Math.max(3, (value / Math.max(1, max)) * 100)}%` }}
      />
    </div>
  );
}

export default function Report({
  countries,
  tree,
  counters,
  stops,
  km,
  days,
  periodLabel,
  filterLabel,
  fileName,
  onReady,
}: Props) {
  const byDays = useMemo(
    () =>
      [...countries].sort(
        (a, b) => b.days - a.days || b.stops - a.stops || a.name.localeCompare(b.name, "it"),
      ),
    [countries],
  );
  const maxDays = byDays.length ? Math.max(1, byDays[0].days) : 1;

  const daysByCode = useMemo(() => {
    const map = new Map<string, number>();
    for (const country of countries) {
      if (country.code) map.set(country.code.toUpperCase(), country.days);
    }
    return map;
  }, [countries]);

  const italy = useMemo(
    () =>
      tree.find((node) => node.cc?.toUpperCase() === "IT") ??
      tree.find((node) => node.label === "Italia") ??
      null,
    [tree],
  );

  const regions = useMemo(
    () =>
      (italy?.children ?? [])
        .map((region) => ({
          label: region.label,
          days: daysOf(region),
          provinces: region.children.length,
          cities: region.children.reduce((sum, province) => sum + province.children.length, 0),
        }))
        .sort((a, b) => b.days - a.days || a.label.localeCompare(b.label, "it")),
    [italy],
  );

  const provinces = useMemo(
    () =>
      regions.flatMap((region) => {
        const node = italy?.children.find((entry) => entry.label === region.label);
        return (node?.children ?? []).map((province) => ({
          label: province.label,
          region: region.label,
          days: daysOf(province),
        }));
      }),
    [italy, regions],
  );

  const cities = useMemo(() => {
    const out: { name: string; country: string; region: string; days: number }[] = [];
    for (const country of tree) {
      for (const region of country.children) {
        for (const province of region.children) {
          for (const city of province.children) {
            out.push({
              name: city.label,
              country: country.label,
              region: province.label === region.label ? region.label : `${province.label}, ${region.label}`,
              days: daysOf(city),
            });
          }
        }
      }
    }
    return out.sort((a, b) => b.days - a.days || a.name.localeCompare(b.name, "it")).slice(0, 60);
  }, [tree]);

  const maxRegionDays = regions.length ? Math.max(1, regions[0].days) : 1;
  const maxCityDays = cities.length ? Math.max(1, cities[0].days) : 1;
  const today = new Date().toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });
  const timeOnSite = sumDuration(stops);

  return (
    <div className="print-report">
      <header className="border-b border-[#d8ded9] pb-3">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[8.5pt] uppercase tracking-[0.22em] text-[#6b7280]">
              Timeline · Google Maps
            </p>
            <h1 className="mt-1 text-[22pt] font-semibold leading-none tracking-tight">I miei viaggi</h1>
          </div>
          <div className="text-right text-[9pt] leading-relaxed text-[#6b7280]">
            <div className="font-medium text-[#111827]">Periodo: {filterLabel}</div>
            <div>{periodLabel}</div>
            <div>Stampato il {today}</div>
          </div>
        </div>
      </header>

      {!stops.length ? (
        <section className="mt-6">
          <p className="text-[11pt] text-[#4b5563]">
            Nessuna sosta nel periodo scelto. Scegli un altro anno nell&apos;app e stampa di nuovo.
          </p>
        </section>
      ) : (
        <>
          <section className="mt-4 grid grid-cols-6 gap-2">
            {[
              ["Paesi", formatNumber(counters.countries)],
              ["Regioni", formatNumber(counters.regions)],
              ["Province", formatNumber(counters.provinces)],
              ["Città", formatNumber(counters.cities)],
              ["Giorni", formatNumber(days)],
              ["Km circa", formatKm(km)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-md border border-[#e2e6e3] px-2 py-1.5">
                <div className="text-[7.5pt] uppercase tracking-wide text-[#6b7280]">{label}</div>
                <div className="mt-0.5 text-[13pt] font-semibold leading-none tabular">{value}</div>
              </div>
            ))}
          </section>

          <section className="mt-4">
            <h2 className="text-[12pt] font-semibold">Mappa dei paesi visitati</h2>
            <p className="mb-1.5 text-[8.5pt] text-[#6b7280]">
              Colore più scuro = più giorni passati nel paese
            </p>
            <div className="overflow-hidden rounded-md border border-[#e2e6e3]">
              <WorldSvg daysByCode={daysByCode} onReady={onReady} />
            </div>
            <div className="mt-1.5 flex items-center gap-1.5 text-[8pt] text-[#6b7280]">
              <span>meno giorni</span>
              {["#cde9e1", "#8bcabc", "#41a091", "#187669", "#0b4d45"].map((color) => (
                <span key={color} className="h-2 w-2 rounded-[1px]" style={{ background: color }} />
              ))}
              <span>più giorni</span>
              <span className="ml-auto">Dati: {fileName}</span>
            </div>
          </section>

          <section className="mt-4">
            <h2 className="text-[12pt] font-semibold">Paesi per giorni</h2>
            <table className="mt-1">
              <thead>
                <tr>
                  <th>Paese</th>
                  <th>Continente</th>
                  <th className="text-right">Giorni</th>
                  <th className="text-right">Soste</th>
                  <th className="text-right">Città</th>
                  <th>Periodo</th>
                </tr>
              </thead>
              <tbody>
                {byDays.map((country) => (
                  <tr key={country.code || country.name}>
                    <td className="font-medium">
                      {country.name}
                      <Bar value={country.days} max={maxDays} />
                    </td>
                    <td className="text-[#4b5563]">{country.continent}</td>
                    <td className="text-right font-semibold tabular">{formatNumber(country.days)}</td>
                    <td className="text-right tabular">{formatNumber(country.stops)}</td>
                    <td className="text-right tabular">{formatNumber(country.cities)}</td>
                    <td className="text-[#4b5563]">{yearsLabel(country.first, country.last)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {regions.length ? (
            <section className="mt-4">
              <h2 className="text-[12pt] font-semibold">Italia · regioni per giorni</h2>
              <table className="mt-1">
                <thead>
                  <tr>
                    <th>Regione</th>
                    <th className="text-right">Giorni</th>
                    <th className="text-right">Province</th>
                    <th className="text-right">Comuni</th>
                  </tr>
                </thead>
                <tbody>
                  {regions.map((region) => (
                    <tr key={region.label}>
                      <td className="font-medium">
                        {region.label}
                        <Bar value={region.days} max={maxRegionDays} />
                      </td>
                      <td className="text-right font-semibold tabular">{formatNumber(region.days)}</td>
                      <td className="text-right tabular">{formatNumber(region.provinces)}</td>
                      <td className="text-right tabular">{formatNumber(region.cities)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ) : null}

          {provinces.length ? (
            <section className="print-break mt-4">
              <h2 className="text-[12pt] font-semibold">Italia · province visitate</h2>
              <table className="mt-1">
                <thead>
                  <tr>
                    <th>Provincia</th>
                    <th>Regione</th>
                    <th className="text-right">Giorni</th>
                  </tr>
                </thead>
                <tbody>
                  {provinces.map((province) => (
                    <tr key={`${province.region}-${province.label}`}>
                      <td className="font-medium">{province.label}</td>
                      <td className="text-[#4b5563]">{province.region}</td>
                      <td className="text-right font-semibold tabular">{formatNumber(province.days)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ) : null}

          <section className="print-break mt-4">
            <h2 className="text-[12pt] font-semibold">Città per giorni</h2>
            <p className="mb-1.5 text-[8.5pt] text-[#6b7280]">
              {cities.length} città con più giorni nel periodo
            </p>
            <table className="mt-1">
              <thead>
                <tr>
                  <th>Città</th>
                  <th>Provincia / Regione</th>
                  <th>Paese</th>
                  <th className="text-right">Giorni</th>
                </tr>
              </thead>
              <tbody>
                {cities.map((city, index) => (
                  <tr key={`${city.name}-${index}`}>
                    <td className="font-medium">
                      {city.name}
                      <Bar value={city.days} max={maxCityDays} />
                    </td>
                    <td className="text-[#4b5563]">{city.region}</td>
                    <td className="text-[#4b5563]">{city.country}</td>
                    <td className="text-right font-semibold tabular">{formatNumber(city.days)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <footer className="mt-5 border-t border-[#d8ded9] pt-2 text-[8pt] text-[#6b7280]">
            {formatNumber(stops.length)} soste · {Math.round(timeOnSite / 3600000)} ore sul posto · dati solo
            sul dispositivo
          </footer>
        </>
      )}
    </div>
  );
}
