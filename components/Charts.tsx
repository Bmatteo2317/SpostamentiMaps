"use client";

import { memo, useMemo } from "react";
import { Card, CardHeader } from "./ui";
import { MONTHS_SHORT, formatNumber } from "@/lib/format";
import type { CountryStat } from "@/lib/world";
import type { Stop } from "@/lib/types";

const SEGMENT_COLORS = ["#126c60", "#45a294", "#f0b429", "#e0674f", "#7c6cf0", "#94a3b8"];

/** Soste per anno, con l'anno scelto nel filtro evidenziato */
export const YearBars = memo(function YearBars({
  stops,
  activeYear,
}: {
  stops: Stop[];
  activeYear: number | "all";
}) {
  const data = useMemo(() => {
    const map = new Map<number, number>();
    for (const stop of stops) {
      const year = new Date(stop.start).getFullYear();
      map.set(year, (map.get(year) ?? 0) + 1);
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [stops]);

  const max = Math.max(1, ...data.map(([, count]) => count));
  const showValues = data.length <= 8;

  return (
    <Card>
      <CardHeader title="Soste per anno" hint="Tutto lo storico, filtro escluso" />
      <div className="px-4 pb-4 pt-4">
        {data.length ? (
          <div className="flex h-[132px] items-end gap-1.5">
            {data.map(([year, count]) => {
              const active = activeYear === year;
              return (
                <div key={year} className="flex h-full min-w-0 flex-1 flex-col justify-end gap-1">
                  {showValues ? (
                    <span
                      className={`tabular text-center text-[10px] leading-none ${
                        active ? "font-semibold text-ink" : "text-ink-mute"
                      }`}
                    >
                      {count}
                    </span>
                  ) : null}
                  <div className="flex flex-1 items-end">
                    <div
                      className="w-full rounded-t-[5px] transition-colors"
                      style={{
                        height: `${Math.max(4, (count / max) * 100)}%`,
                        background: active ? "#126c60" : "#a9d7cc",
                      }}
                      title={`${year}: ${formatNumber(count)} soste`}
                    />
                  </div>
                  <span
                    className={`tabular text-center text-[10px] leading-none ${
                      active ? "font-semibold text-ink" : "text-ink-mute"
                    }`}
                  >
                    {year}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="py-8 text-center text-[12.5px] text-ink-mute">Nessuna sosta registrata</p>
        )}
      </div>
    </Card>
  );
});

/** Soste per mese, sul periodo scelto */
export const MonthBars = memo(function MonthBars({ stops }: { stops: Stop[] }) {
  const data = useMemo(() => {
    const counts = new Array<number>(12).fill(0);
    for (const stop of stops) counts[new Date(stop.start).getMonth()] += 1;
    return counts;
  }, [stops]);

  const max = Math.max(1, ...data);
  const best = data.indexOf(max);

  return (
    <Card>
      <CardHeader
        title="Soste per mese"
        hint={max > 0 ? `Mese più attivo: ${MONTHS_SHORT[best]}` : "Nessun dato nel periodo"}
      />
      <div className="px-3.5 pb-4 pt-4">
        <div className="flex h-[74px] items-end gap-1">
          {data.map((count, index) => (
            <div key={index} className="flex h-full min-w-0 flex-1 flex-col justify-end gap-1">
              <div className="flex flex-1 items-end">
                <div
                  className="w-full rounded-t-[3px]"
                  style={{
                    height: `${Math.max(count ? 5 : 2, (count / max) * 100)}%`,
                    background: count === 0 ? "#e5e7e3" : index === best ? "#126c60" : "#8bcabc",
                  }}
                  title={`${MONTHS_SHORT[index]}: ${count} soste`}
                />
              </div>
              <span className="text-center text-[9px] leading-none text-ink-mute">{MONTHS_SHORT[index]}</span>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
});

/** Quota di soste per paese */
export const CountryDonut = memo(function CountryDonut({
  countries,
  total,
}: {
  countries: CountryStat[];
  total: number;
}) {
  const segments = useMemo(() => {
    const top = countries.slice(0, 5).map((country, index) => ({
      label: country.name,
      value: country.stops,
      color: SEGMENT_COLORS[index],
    }));
    const rest = countries.slice(5).reduce((sum, country) => sum + country.stops, 0);
    return rest > 0 ? [...top, { label: "Altri paesi", value: rest, color: SEGMENT_COLORS[5] }] : top;
  }, [countries]);

  const sum = Math.max(1, segments.reduce((acc, segment) => acc + segment.value, 0));
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <Card>
      <CardHeader title="Da dove vieni" hint="Quota di soste per paese" />
      <div className="px-4 pb-4 pt-4">
        {segments.length ? (
          <div className="flex items-center gap-4">
            <div className="relative h-[124px] w-[124px] shrink-0">
              <svg viewBox="0 0 132 132" className="h-full w-full" role="img" aria-label="Soste per paese">
                <circle cx="66" cy="66" r={radius} fill="none" stroke="#eef0ec" strokeWidth="16" />
                {segments.map((segment) => {
                  const length = (segment.value / sum) * circumference;
                  const dash = `${Math.max(0.8, length - 1.5)} ${circumference}`;
                  const element = (
                    <circle
                      key={segment.label}
                      cx="66"
                      cy="66"
                      r={radius}
                      fill="none"
                      stroke={segment.color}
                      strokeWidth="16"
                      strokeDasharray={dash}
                      strokeDashoffset={-offset}
                      transform="rotate(-90 66 66)"
                    />
                  );
                  offset += length;
                  return element;
                })}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="tabular text-[22px] font-semibold leading-none">{countries.length}</span>
                <span className="mt-0.5 text-[10px] text-ink-mute">paesi</span>
              </div>
            </div>
            <ul className="min-w-0 flex-1 space-y-1.5">
              {segments.map((segment) => (
                <li key={segment.label} className="flex items-center gap-2 text-[12px]">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: segment.color }} />
                  <span className="min-w-0 flex-1 truncate text-ink-soft">{segment.label}</span>
                  <span className="tabular shrink-0 text-[11px] text-ink-mute">
                    {Math.round((segment.value / Math.max(1, total)) * 100)}%
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="py-8 text-center text-[12.5px] text-ink-mute">Nessun paese nel periodo scelto</p>
        )}
      </div>
    </Card>
  );
});
