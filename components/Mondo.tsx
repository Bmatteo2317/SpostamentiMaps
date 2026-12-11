"use client";

import { memo, useMemo, useState } from "react";
import AreaMap from "./AreaMap";
import { Flag } from "./Flag";
import { Icon } from "./icons";
import { Button, Card, CardHeader, Pill } from "./ui";
import { formatDate, formatNumber } from "@/lib/format";
import { WORLD_COUNTRY_COUNT, yearsLabel, type CountryStat } from "@/lib/world";
import type { TreeNode } from "@/lib/hierarchy";
import type { Stop } from "@/lib/types";

type Props = {
  countries: CountryStat[];
  tree: TreeNode[];
  onOpenMap: (stops: Stop[]) => void;
};

/** oggetto stabile: AreaMap lo usa come dipendenza dell'effetto */
const DAY_UNIT = { one: "giorno", many: "giorni" };

function Mondo({ countries, tree, onOpenMap }: Props) {
  const [selected, setSelected] = useState<string | null>(null);

  const selectedCountry = useMemo(
    () => countries.find((country) => country.name === selected) ?? null,
    [countries, selected],
  );

  const node = useMemo(() => {
    if (!selectedCountry) return null;
    const code = selectedCountry.code.toUpperCase();
    return (
      tree.find((entry) => (code && entry.cc?.toUpperCase() === code) || entry.label === selectedCountry.name) ??
      null
    );
  }, [tree, selectedCountry]);

  // il colore della mappa cresce con i giorni passati in ogni paese
  const areas = useMemo(
    () => countries.map((country) => ({ code: country.code, name: country.name, visits: country.days })),
    [countries],
  );

  const ranking = useMemo(
    () =>
      [...countries].sort(
        (a, b) => b.days - a.days || b.stops - a.stops || a.name.localeCompare(b.name, "it"),
      ),
    [countries],
  );

  const maxDays = ranking.length ? Math.max(1, ranking[0].days) : 1;

  const continents = useMemo(
    () => new Set(countries.map((country) => country.continent)).size,
    [countries],
  );

  const detail = useMemo(() => {
    if (!node) return null;
    const cities = node.children
      .flatMap((region) => region.children.flatMap((province) => province.children))
      .sort((a, b) => b.visits - a.visits);
    return { cities: cities.slice(0, 6), regions: node.children };
  }, [node]);

  return (
    <div className="space-y-3">
      <Card>
        <CardHeader
          title="Mondo esplorato"
          hint="Il colore cresce con i giorni passati in ogni paese"
          action={
            <Pill tone="brand" className="whitespace-nowrap">
              {countries.length} / {WORLD_COUNTRY_COUNT}
            </Pill>
          }
        />
        <div className="px-3 pb-3 pt-3 sm:px-4">
          <AreaMap
            scope="country"
            source="countries"
            areas={areas}
            selected={selected}
            onSelect={setSelected}
            height="clamp(250px, 46vh, 420px)"
            unit={DAY_UNIT}
          />
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-1.5 text-[10.5px] text-ink-mute">
              <span>meno</span>
              {["#cde9e1", "#8bcabc", "#41a091", "#187669", "#0b4d45"].map((color) => (
                <span key={color} className="h-2.5 w-2.5 rounded-[2px]" style={{ background: color }} />
              ))}
              <span>più giorni</span>
            </div>
            <span className="text-[10px] text-ink-mute">Confini: Natural Earth</span>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-3 gap-2.5">
        <Mini label="Paesi" value={formatNumber(countries.length)} />
        <Mini label="Continenti" value={formatNumber(continents)} />
        <Mini label="Città" value={formatNumber(countries.reduce((sum, country) => sum + country.cities, 0))} />
      </div>

      <Card>
        <CardHeader
          title="Classifica per giorni"
          hint={
            ranking.length
              ? "Dal più alto: giorni passati in ogni paese"
              : "Carica i dati per vedere la classifica"
          }
          action={
            ranking.length ? (
              <Pill tone="neutral" className="whitespace-nowrap">
                max {formatNumber(maxDays)} {maxDays === 1 ? "giorno" : "giorni"}
              </Pill>
            ) : null
          }
        />
        <div className="px-2 pb-2 pt-2">
          {ranking.length ? (
            <ol className="divide-y divide-ink/[0.06]">
              {ranking.map((country, index) => (
                <li key={country.code || country.name}>
                  <button
                    type="button"
                    onClick={() => setSelected(country.name)}
                    className={`w-full rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-sand ${
                      selected === country.name ? "bg-sand" : ""
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="tabular w-5 shrink-0 text-[11px] font-medium text-ink-mute">
                        {index + 1}
                      </span>
                      <Flag code={country.code} className="h-6 w-8 shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-medium text-ink">
                          {country.name}
                        </span>
                        <span className="block truncate text-[11px] text-ink-mute">
                          {country.continent} · {country.cities} città ·{" "}
                          {yearsLabel(country.first, country.last)}
                        </span>
                      </span>
                      <span className="tabular shrink-0 text-[13px] font-semibold text-ink">
                        {formatNumber(country.days)}
                        <span className="ml-1 text-[10.5px] font-normal text-ink-mute">gg</span>
                      </span>
                    </div>
                    <div className="ml-8 mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink/[0.06]">
                      <div
                        className="h-full rounded-full bg-brand-500"
                        style={{ width: `${Math.max(4, (country.days / maxDays) * 100)}%` }}
                      />
                    </div>
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <div className="px-3 py-8 text-center">
              <Icon name="globe" className="mx-auto h-6 w-6 text-ink-mute" />
              <p className="mt-2 text-[13px] text-ink-soft">Nessun paese in questo periodo</p>
              <p className="mt-1 text-[11px] text-ink-mute">Azzera il filtro per vedere tutto lo storico</p>
            </div>
          )}
        </div>
      </Card>

      {selectedCountry ? (
        <Card className="animate-expand">
          <div className="flex items-start gap-3 p-4">
            <Flag code={selectedCountry.code} className="mt-0.5 h-8 w-11 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="truncate text-[16px] font-semibold leading-tight">{selectedCountry.name}</h2>
                  <p className="text-[11.5px] text-ink-mute">
                    {selectedCountry.continent} · {yearsLabel(selectedCountry.first, selectedCountry.last)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  aria-label="Chiudi"
                  className="rounded-lg p-1 text-ink-mute transition-colors hover:bg-ink/5 hover:text-ink"
                >
                  <Icon name="close" className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2">
                <Mini label="Giorni" value={formatNumber(selectedCountry.days)} />
                <Mini label="Soste" value={formatNumber(selectedCountry.stops)} />
                <Mini label="Città" value={formatNumber(selectedCountry.cities)} />
              </div>

              {detail ? (
                <>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {detail.regions.slice(0, 8).map((region) => (
                      <span
                        key={region.id}
                        className="rounded-full bg-ink/[0.04] px-2 py-0.5 text-[11px] text-ink-soft"
                      >
                        {region.label} · {region.visits}
                      </span>
                    ))}
                  </div>

                  <ul className="mt-3 space-y-1 border-t border-ink/[0.06] pt-2">
                    {detail.cities.map((city) => (
                      <li key={city.id} className="flex items-center justify-between gap-2 py-0.5 text-[12px]">
                        <span className="truncate text-ink-soft">{city.label}</span>
                        <span className="tabular shrink-0 text-[11px] text-ink-mute">{city.visits} visite</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-ink-mute">
                      Prima visita: {formatDate(selectedCountry.first)}
                    </span>
                    <Button size="sm" variant="secondary" onClick={() => onOpenMap(node?.stops ?? [])}>
                      Apri mappa
                      <Icon name="arrow" className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </Card>
      ) : null}
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-ink/[0.07] bg-white px-3 py-2">
      <div className="text-[10.5px] font-medium text-ink-mute">{label}</div>
      <div className="tabular mt-1 text-[17px] font-semibold leading-none">{value}</div>
    </div>
  );
}

export default memo(Mondo);
