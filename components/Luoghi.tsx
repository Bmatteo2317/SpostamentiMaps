"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import TravelMap from "./TravelMap";
import { Icon } from "./icons";
import { Button, Card, CardHeader, Pill } from "./ui";
import { formatDate, formatDuration, formatTime, formatNumber } from "@/lib/format";
import { sumDuration, type Level, type TreeNode } from "@/lib/hierarchy";
import type { Stop } from "@/lib/types";

type Props = {
  tree: TreeNode[];
  stops: Stop[];
  filterActive: boolean;
  onOpenMap: (stops: Stop[]) => void;
};

const LEVEL_DOT: Record<Level, string> = {
  country: "bg-brand-600",
  region: "bg-brand-400",
  province: "bg-amber-400",
  city: "bg-ink/25",
};

const VISIT_PREVIEW = 10;

function flagEmoji(code?: string): string | null {
  if (!code || !/^[A-Za-z]{2}$/.test(code)) return null;
  return String.fromCodePoint(
    ...code
      .toUpperCase()
      .split("")
      .map((char) => 0x1f1e6 + char.charCodeAt(0) - 65),
  );
}

function collectIds(nodes: TreeNode[], out: string[] = []): string[] {
  for (const node of nodes) {
    out.push(node.id);
    collectIds(node.children, out);
  }
  return out;
}

function placeLabel(stop: Stop): string {
  if (stop.name) return stop.name;
  const display = stop.geo?.displayName;
  if (display) return display.split(",")[0]?.trim() || "Sosta";
  return "Sosta";
}

export default function Luoghi({ tree, stops, filterActive, onOpenMap }: Props) {
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const knownRef = useRef<Set<string>>(new Set());
  const allIds = useMemo(() => collectIds(tree), [tree]);
  const totalTime = useMemo(() => sumDuration(stops), [stops]);

  // apre solo i paesi: le città si caricano quando le apri tu
  useEffect(() => {
    const ids = new Set(allIds);
    setOpen((current) => {
      const next = new Set<string>();
      for (const id of current) if (ids.has(id)) next.add(id);
      for (const node of tree) if (!knownRef.current.has(node.id)) next.add(node.id);
      return next;
    });
    knownRef.current = ids;
  }, [allIds, tree]);

  const allOpen = allIds.length > 0 && open.size >= allIds.length;

  const toggle = (id: string) => {
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (!tree.length) {
    return (
      <Card className="p-6 text-center">
        <Icon name="pin" className="mx-auto h-6 w-6 text-ink-mute" />
        <p className="mt-3 text-[14px] font-medium">Nessun luogo in questo periodo</p>
        <p className="mt-1 text-[12.5px] text-ink-mute">
          {filterActive
            ? "Azzera il filtro per vedere tutto lo storico."
            : "Carica un export della Timeline per popolare l'elenco."}
        </p>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader
        title="Paesi, regioni, province e città"
        hint={`${formatNumber(stops.length)} soste · ${formatDuration(totalTime)} sul posto`}
        action={
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setOpen(allOpen ? new Set() : new Set(allIds))}
          >
            {allOpen ? "Chiudi tutto" : "Apri tutto"}
          </Button>
        }
      />
      <div className="px-2 pb-3 pt-2 sm:px-3">
        <ul>
          {tree.map((node) => (
            <Branch key={node.id} node={node} depth={0} open={open} toggle={toggle} onOpenMap={onOpenMap} />
          ))}
        </ul>
      </div>
    </Card>
  );
}

function Branch({
  node,
  depth,
  open,
  toggle,
  onOpenMap,
}: {
  node: TreeNode;
  depth: number;
  open: Set<string>;
  toggle: (id: string) => void;
  onOpenMap: (stops: Stop[]) => void;
}) {
  const isOpen = open.has(node.id);
  const expandable = node.children.length > 0 || node.level === "city";
  const flag = node.level === "country" ? flagEmoji(node.cc) : null;

  return (
    <li>
      <button
        type="button"
        onClick={() => toggle(node.id)}
        aria-expanded={isOpen}
        className={`group flex w-full items-center gap-2 rounded-xl py-2 pr-2 text-left transition-colors duration-150 hover:bg-sand active:bg-ink/[0.04] ${
          node.level === "country" ? "mt-0.5" : ""
        }`}
        style={{ paddingLeft: 8 + depth * 14 }}
      >
        <Icon
          name="chevron"
          className={`h-3.5 w-3.5 shrink-0 text-ink-mute transition-transform duration-200 ${
            isOpen ? "rotate-90" : ""
          } ${expandable ? "" : "opacity-0"}`}
        />
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${LEVEL_DOT[node.level]}`} />
        <span
          className={`min-w-0 flex-1 truncate ${
            node.level === "country"
              ? "text-[14.5px] font-semibold text-ink"
              : node.level === "region"
                ? "text-[13.5px] font-medium text-ink"
                : "text-[13px] text-ink-soft"
          }`}
        >
          {flag ? <span className="mr-1.5">{flag}</span> : null}
          {node.label}
        </span>
        <span className="tabular shrink-0 rounded-full bg-ink/[0.04] px-2 py-0.5 text-[11px] text-ink-mute">
          {node.visits} {node.visits === 1 ? "visita" : "visite"}
          <span className="mx-1 text-ink/20">·</span>
          {formatDuration(node.durationMs)}
        </span>
      </button>

      {isOpen && node.children.length > 0 ? (
        <ul className="animate-expand">
          {node.children.map((child) => (
            <Branch
              key={child.id}
              node={child}
              depth={depth + 1}
              open={open}
              toggle={toggle}
              onOpenMap={onOpenMap}
            />
          ))}
        </ul>
      ) : null}

      {isOpen && node.level === "city" ? (
        <CityDetail node={node} depth={depth} onOpenMap={onOpenMap} />
      ) : null}
    </li>
  );
}

const CityDetail = memo(function CityDetail({
  node,
  depth,
  onOpenMap,
}: {
  node: TreeNode;
  depth: number;
  onOpenMap: (stops: Stop[]) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const visits = useMemo(() => [...node.stops].sort((a, b) => b.start - a.start), [node.stops]);
  const visible = showAll ? visits : visits.slice(0, VISIT_PREVIEW);
  const mapStops = useMemo(
    () =>
      visits.map((stop) => ({
        lat: stop.lat,
        lon: stop.lon,
        start: stop.start,
        end: stop.end,
        label: placeLabel(stop),
      })),
    [visits],
  );

  return (
    <div className="mb-3 mt-1 space-y-3 animate-expand" style={{ paddingLeft: 8 + depth * 14 }}>
      <TravelMap
        stops={mapStops}
        focus={{ lat: node.lat, lon: node.lon, zoom: 13 }}
        height={200}
        markFocus={false}
      />

      <div className="flex items-center justify-between gap-2">
        <Pill tone="muted">
          <Icon name="clock" className="h-3 w-3" />
          {visits.length} {visits.length === 1 ? "visita" : "visite"} · {formatDuration(node.durationMs)}
        </Pill>
        <Button size="sm" variant="secondary" onClick={() => onOpenMap(node.stops)}>
          Apri nella mappa
          <Icon name="arrow" className="h-3.5 w-3.5" />
        </Button>
      </div>

      <ul className="divide-y divide-ink/[0.06] overflow-hidden rounded-xl border border-ink/[0.07] bg-white">
        {visible.map((stop, index) => (
          <li key={`${stop.start}-${index}`} className="flex items-start justify-between gap-3 px-3 py-2.5">
            <div className="min-w-0">
              <div className="truncate text-[12.5px] font-medium text-ink">{placeLabel(stop)}</div>
              <div className="tabular text-[11px] text-ink-mute">
                {formatDate(stop.start)} · {formatTime(stop.start)}–{formatTime(stop.end)}
              </div>
            </div>
            <div className="tabular shrink-0 text-[11px] font-medium text-ink-soft">
              {formatDuration(stop.end - stop.start)}
            </div>
          </li>
        ))}
      </ul>

      {visits.length > VISIT_PREVIEW ? (
        <button
          type="button"
          onClick={() => setShowAll((value) => !value)}
          className="w-full rounded-xl border border-ink/10 bg-white py-2 text-[12px] font-medium text-ink-soft transition-colors hover:bg-sand"
        >
          {showAll ? "Mostra meno" : `Mostra tutte le ${visits.length} visite`}
        </button>
      ) : null}
    </div>
  );
});
