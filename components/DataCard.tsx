"use client";

import { useRef } from "react";
import { Icon } from "./icons";
import { Button, Card, CardHeader } from "./ui";
import { formatDate, formatNumber } from "@/lib/format";
import type { Dataset } from "@/lib/types";

type Props = {
  dataset: Dataset;
  onFile: (file: File) => void | Promise<void>;
  onReset: () => void | Promise<void>;
  busy: { label: string; ratio?: number } | null;
};

export default function DataCard({ dataset, onFile, onReset, busy }: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  return (
    <Card>
      <CardHeader title="I tuoi dati" hint="Salvati solo su questo dispositivo" />
      <div className="px-4 pb-4 pt-3 sm:px-5">
        <dl className="space-y-1.5 text-[12.5px]">
          <div className="flex justify-between gap-3">
            <dt className="text-ink-mute">File</dt>
            <dd className="truncate text-right font-medium text-ink" title={dataset.fileName}>
              {dataset.fileName}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-ink-mute">Formato</dt>
            <dd className="text-right text-ink-soft">{dataset.format}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-ink-mute">Soste</dt>
            <dd className="tabular text-right text-ink-soft">{formatNumber(dataset.stops.length)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-ink-mute">Punti GPS letti</dt>
            <dd className="tabular text-right text-ink-soft">{formatNumber(dataset.pointCount)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-ink-mute">Importato il</dt>
            <dd className="text-right text-ink-soft">{formatDate(dataset.createdAt)}</dd>
          </div>
        </dl>

        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => inputRef.current?.click()} disabled={!!busy}>
            <Icon name="refresh" className="h-3.5 w-3.5" />
            Importa un altro file
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              if (
                window.confirm(
                  "Cancellare tutti i dati salvati su questo dispositivo? L'operazione non si può annullare.",
                )
              ) {
                void onReset();
              }
            }}
          >
            <Icon name="trash" className="h-3.5 w-3.5" />
            Cancella i miei dati
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void onFile(file);
              event.target.value = "";
            }}
          />
        </div>
      </div>
    </Card>
  );
}
