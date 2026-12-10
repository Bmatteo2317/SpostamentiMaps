"use client";

import { useRef, useState, type DragEvent } from "react";
import { Icon } from "./icons";
import { Button } from "./ui";

type Props = {
  onFile: (file: File) => void | Promise<void>;
  onSample: () => void | Promise<void>;
  busy: { label: string; ratio?: number } | null;
  error: string | null;
};

const ANDROID_STEPS = [
  "Apri Impostazioni sul telefono",
  "Posizione → Servizi di posizione",
  "Timeline → Esporta i dati della Timeline",
  "Salva il file location-history.json e caricalo qui",
];

const IPHONE_STEPS = [
  "Apri Google Maps e tocca la foto profilo",
  "Impostazioni → Posizione e privacy",
  "Esporta i dati della Timeline",
  "Salva il file e caricalo qui",
];

export default function UploadScreen({ onFile, onSample, busy, error }: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [instructions, setInstructions] = useState<"android" | "iphone">("android");

  const pick = (file: File | undefined | null) => {
    if (!file) return;
    void onFile(file);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    pick(file);
  };

  return (
    <div className="mx-auto w-full max-w-2xl animate-fade-up px-5 pb-16 pt-10 sm:pt-16">
      <div className="flex items-center gap-2.5">
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-card">
          <Icon name="globe" className="h-5 w-5" />
        </span>
        <div className="leading-tight">
          <div className="text-sm font-semibold">Timeline</div>
          <div className="text-[11px] text-ink-mute">I viaggi di Matteo</div>
        </div>
      </div>

      <h1 className="mt-8 text-[30px] font-semibold leading-[1.1] tracking-tight sm:text-4xl">
        Dove sei stato,
        <br />
        <span className="bg-gradient-to-r from-brand-700 via-brand-500 to-brand-400 bg-clip-text text-transparent">
          anno per anno.
        </span>
      </h1>
      <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-ink-soft">
        Carica il file della Timeline di Google Maps: l&apos;app raggruppa le tue soste in{" "}
        <strong className="font-semibold text-ink">paesi, regioni, province e città</strong>, disegna la{" "}
        <strong className="font-semibold text-ink">mappa del mondo esplorato</strong>, il tuo{" "}
        <strong className="font-semibold text-ink">passaporto</strong> con un timbro per nazione e i{" "}
        <strong className="font-semibold text-ink">grafici</strong> per anno e mese.
      </p>

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`mt-7 rounded-2xl border-2 border-dashed p-6 text-center transition-all duration-200 sm:p-10 ${
          dragging
            ? "scale-[1.01] border-brand-500 bg-brand-50 shadow-lift"
            : "border-ink/15 bg-white/70 hover:border-brand-300 hover:bg-white"
        }`}
      >
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-50 to-brand-100 text-brand-700 ring-1 ring-brand-100">
          <Icon name="upload" className="h-6 w-6" />
        </span>
        <p className="mt-4 text-[15px] font-medium">Trascina qui il file JSON</p>
        <p className="mt-1 text-[13px] text-ink-mute">
          location-history.json · Records.json · file mensili del Takeout · Timeline Edits.json
        </p>
        <div className="mt-5 flex flex-col items-center justify-center gap-2 sm:flex-row">
          <Button variant="primary" onClick={() => inputRef.current?.click()} disabled={!!busy}>
            <Icon name="upload" className="h-4 w-4" />
            Scegli il file
          </Button>
          <Button variant="secondary" onClick={() => void onSample()} disabled={!!busy}>
            Carica dati di esempio
          </Button>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(event) => {
            pick(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <p className="mt-4 text-[11px] text-ink-mute">File grandi (100 MB e oltre) sono supportati</p>
      </div>

      {busy ? (
        <div className="mt-4 rounded-2xl border border-ink/10 bg-white p-4 shadow-card">
          <div className="flex items-center gap-2 text-[13px] font-medium">
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
            {busy.label}
          </div>
          {typeof busy.ratio === "number" ? (
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-ink/10">
              <div
                className="h-full rounded-full bg-brand-500 transition-[width]"
                style={{ width: `${Math.round(busy.ratio * 100)}%` }}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-[13px] text-red-800">
          <div className="flex items-start gap-2">
            <Icon name="info" className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        </div>
      ) : null}

      <section className="mt-8 rounded-2xl border border-ink/[0.07] bg-white shadow-card">
        <div className="flex gap-1 border-b border-ink/[0.07] p-2">
          {(["android", "iphone"] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setInstructions(key)}
              className={`flex-1 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors ${
                instructions === key ? "bg-brand-50 text-brand-700" : "text-ink-mute hover:text-ink"
              }`}
            >
              {key === "android" ? "Android" : "iPhone"}
            </button>
          ))}
        </div>
        <ol className="space-y-2.5 p-4 sm:p-5">
          {(instructions === "android" ? ANDROID_STEPS : IPHONE_STEPS).map((step, index) => (
            <li key={step} className="flex gap-3 text-[13.5px] leading-snug text-ink-soft">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ink/[0.06] text-[11px] font-semibold text-ink-soft">
                {index + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-4 rounded-2xl border border-brand-100 bg-brand-50/60 p-4">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 text-brand-700">
            <Icon name="shield" className="h-5 w-5" />
          </span>
          <div className="text-[13px] leading-relaxed text-brand-900/80">
            <p className="font-semibold text-brand-900">I tuoi dati restano sul tuo dispositivo</p>
            <p className="mt-1">
              Il file non viene mai caricato su un server e non esiste alcun account: l&apos;analisi
              avviene nel browser e i risultati restano nella memoria locale del telefono.
            </p>
            <p className="mt-2 text-brand-900/70">
              Per dare un nome ai luoghi, solo le coordinate delle soste vengono inviate a OpenStreetMap
              (Nominatim), una richiesta al secondo; le risposte restano in cache sul dispositivo.
            </p>
          </div>
        </div>
      </section>

      <p className="mt-6 text-center text-[11px] text-ink-mute">
        Nessun backend, nessun tracciamento. Puoi cancellare tutto in qualsiasi momento.
      </p>
    </div>
  );
}
