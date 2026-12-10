"use client";

import { memo, useMemo, useState } from "react";
import AreaMap from "./AreaMap";
import { Icon } from "./icons";
import { Button, Card, CardHeader, Pill } from "./ui";
import { formatDate, formatNumber } from "@/lib/format";
import { areaKey } from "@/lib/italy";
import type { TreeNode } from "@/lib/hierarchy";
import type { Stop } from "@/lib/types";

type Props = {
  tree: TreeNode[];
  onOpenMap: (stops: Stop[]) => void;
};

function lastVisit(city: TreeNode): number {
  return city.stops.reduce((latest, stop) => Math.max(latest, stop.start), 0);
}

function Italia({ tree, onOpenMap }: Props) {
  const [level, setLevel] = useState<"regions" | "provinces">("regions");
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [openRegions, setOpenRegions] = useState<Set<string>>(() => new Set());
  const [openProvince, setOpenProvince] = useState<string | null>(null);

  const italy = useMemo(
    () =>
      tree.find((node) => node.cc?.toUpperCase() === "IT") ??
      tree.find((node) => node.label === "Italia") ??
      null,
    [tree],
  );

  const regions = italy?.children ?? [];

  const provinces = useMemo(
    () => regions.flatMap((region) => region.children.map((province) => ({ province, region }))),
    [regions],
  );

  const comuni = useMemo(
    () =>
      provinces.flatMap(({ province, region }) =>
        province.children.map((city) => ({ city, province, region })),
      ),
    [provinces],
  );

  const areas = useMemo(
    () =>
      level === "regions"
        ? regions.map((region) => ({ name: region.label, visits: region.visits }))
        : provinces.map(({ province }) => ({ name: province.label, visits: province.visits })),
    [level, regions, provinces],
  );

  const results = useMemo(() => {
    const text = query.trim().toLowerCase();
    if (text.length < 2) return [];
    return comuni
      .filter(
        (entry) =>
          entry.city.label.toLowerCase().includes(text) || entry.province.label.toLowerCase().includes(text),
      )
      .slice(0, 40);
  }, [query, comuni]);

  const toggleRegion = (id: string) => {
    setOpenRegions((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectArea = (name: string) => {
    setSelected(name);
    if (level === "provinces") {
      const found = provinces.find(
        (entry) => areaKey(entry.province.label, "province") === areaKey(name, "province"),
      );
      if (found) setOpenRegions((current) => new Set(current).add(found.region.id));
    } else {
      const found = regions.find((region) => areaKey(region.label, "region") === areaKey(name, "region"));
      if (found) setOpenRegions((current) => new Set(current).add(found.id));
    }
  };

  if (!italy || !regions.length) {
    return (
      <Card className="p-6 text-center">
        <Icon name="flag" className="mx-auto h-6 w-6 text-ink-mute" />
        <p className="mt-3 text-[14px] font-medium">Nessuna sosta in Italia</p>
        <p className="mt-1 text-[12.5px] text-ink-mute">
          I luoghi italiani compaiono qui dopo la geocodifica, oppure scegli un altro periodo.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-4 gap-2">
        <Mini label="Regioni" value={regions.length} />
        <Mini label="Province" value={provinces.length} />
        <Mini label="Comuni" value={comuni.length} />
        <Mini label="Soste" value={italy.visits} />
      </div>

      <Card>
        <CardHeader
          title="Italia esplorata"
          hint="La scala di colore segue il numero di soste"
          action={
            <div className="flex rounded-lg bg-ink/[0.05] p-0.5 text-[11px]">
              {(
                [
                  ["regions", "Regioni"],
                  ["provinces", "Province"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setLevel(value)}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    level === value ? "bg-white text-ink shadow-sm" : "text-ink-mute"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          }
        />
        <div className="px-3 pb-3 pt-3 sm:px-4">
          <AreaMap
            scope={level === "regions" ? "region" : "province"}
            source={level === "regions" ? "regions" : "provinces"}
            areas={areas}
            selected={selected}
            onSelect={selectArea}
            height="clamp(300px, 52vh, 460px)"
          />
          <div className="mt-2.5 flex items-center justify-between gap-2 px-1 text-[10.5px] text-ink-mute">
            <div className="flex items-center gap-1.5">
              <span>meno</span>
              {["#cde9e1", "#8bcabc", "#41a091", "#187669", "#0b4d45"].map((color) => (
                <span key={color} className="h-2.5 w-2.5 rounded-[2px]" style={{ background: color }} />
              ))}
              <span>più soste</span>
            </div>
            <span className="text-[10px]">Confini: ISTAT</span>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Regioni, province e comuni"
          hint={`${provinces.length} ${provinces.length === 1 ? "provincia" : "province"} · ${comuni.length} ${
            comuni.length === 1 ? "comune" : "comuni"
          }`}
          action={
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                setOpenRegions((current) =>
                  current.size >= regions.length ? new Set() : new Set(regions.map((region) => region.id)),
                )
              }
            >
              {openRegions.size >= regions.length ? "Chiudi" : "Apri"}
            </Button>
          }
        />
        <div className="px-3 pb-2 pt-2 sm:px-4">
          <div className="relative">
            <Icon
              name="pin"
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-mute"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cerca un comune o una provincia"
              className="w-full rounded-xl border border-ink/10 bg-white py-2 pl-9 pr-3 text-[13px] outline-none transition-colors placeholder:text-ink-mute focus:border-brand-400"
            />
          </div>

          {query.trim().length >= 2 ? (
            <ul className="mt-2 max-h-[320px] divide-y divide-ink/[0.06] overflow-y-auto">
              {results.length ? (
                results.map(({ city, province, region }) => (
                  <li key={city.id}>
                    <button
                      type="button"
                      onClick={() => onOpenMap(city.stops)}
                      className="flex w-full items-center gap-2 rounded-lg px-1 py-2 text-left transition-colors hover:bg-sand"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-ink">{city.label}</span>
                        <span className="block truncate text-[11px] text-ink-mute">
                          {province.label} · {region.label}
                        </span>
                      </span>
                      <span className="tabular shrink-0 text-[11px] text-ink-mute">{city.visits}</span>
                    </button>
                  </li>
                ))
              ) : (
                <li className="px-2 py-4 text-center text-[12px] text-ink-mute">Nessun comune trovato</li>
              )}
            </ul>
          ) : null}
        </div>

        <div className="px-2 pb-3">
          <ul>
            {regions.map((region) => {
              const isOpen = openRegions.has(region.id);
              return (
                <li key={region.id}>
                  <button
                    type="button"
                    onClick={() => toggleRegion(region.id)}
                    aria-expanded={isOpen}
                    className={`flex w-full items-center gap-2 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-sand ${
                      selected && areaKey(region.label, "region") === areaKey(selected, "region") ? "bg-sand" : ""
                    }`}
                  >
                    <Icon
                      name="chevron"
                      className={`h-3.5 w-3.5 shrink-0 text-ink-mute transition-transform duration-200 ${
                        isOpen ? "rotate-90" : ""
                      }`}
                    />
                    <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-ink">{region.label}</span>
                    <span className="tabular shrink-0 rounded-full bg-ink/[0.04] px-2 py-0.5 text-[10.5px] text-ink-mute">
                      {region.children.length} prov. · {region.visits} soste
                    </span>
                  </button>

                  {isOpen ? (
                    <ul className="animate-expand">
                      {region.children.map((province) => {
                        const provinceOpen = openProvince === province.id;
                        return (
                          <li key={province.id}>
                            <button
                              type="button"
                              onClick={() => setOpenProvince(provinceOpen ? null : province.id)}
                              aria-expanded={provinceOpen}
                              className="flex w-full items-center gap-2 rounded-xl py-2 pl-6 pr-2 text-left transition-colors hover:bg-sand"
                            >
                              <Icon
                                name="chevron"
                                className={`h-3 w-3 shrink-0 text-ink-mute transition-transform duration-200 ${
                                  provinceOpen ? "rotate-90" : ""
                                }`}
                              />
                              <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink-soft">
                                {province.label}
                              </span>
                              <span className="tabular shrink-0 text-[10.5px] text-ink-mute">
                                {province.children.length}{" "}
                                {province.children.length === 1 ? "comune" : "comuni"} · {province.visits}
                              </span>
                            </button>

                            {provinceOpen ? (
                              <ul className="animate-expand pb-1 pl-9 pr-2">
                                {province.children.length ? (
                                  province.children.map((city) => (
                                    <li key={city.id}>
                                      <button
                                        type="button"
                                        onClick={() => onOpenMap(city.stops)}
                                        className="flex w-full items-center justify-between gap-2 rounded-lg px-1 py-1.5 text-left transition-colors hover:bg-sand"
                                      >
                                        <span className="min-w-0 truncate text-[12px] text-ink-soft">
                                          {city.label}
                                        </span>
                                        <span className="tabular shrink-0 text-[10.5px] text-ink-mute">
                                          {city.visits} · {formatDate(lastVisit(city))}
                                        </span>
                                      </button>
                                    </li>
                                  ))
                                ) : (
                                  <li className="px-1 py-1.5 text-[11px] text-ink-mute">Nessun comune</li>
                                )}
                              </ul>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      </Card>

      <div className="flex flex-wrap gap-1.5 px-1">
        <Pill tone="muted">
          <Icon name="clock" className="h-3 w-3" />
          {formatNumber(italy.durationMs / 3_600_000)} ore sul posto
        </Pill>
        <Pill tone="muted">
          <Icon name="pin" className="h-3 w-3" />
          {comuni.length} {comuni.length === 1 ? "comune" : "comuni"}
        </Pill>
      </div>
    </div>
  );
}

function Mini({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-ink/[0.07] bg-white px-2.5 py-2">
      <div className="text-[10px] font-medium text-ink-mute">{label}</div>
      <div className="tabular mt-1 text-[16px] font-semibold leading-none">{formatNumber(value)}</div>
    </div>
  );
}

export default memo(Italia);
