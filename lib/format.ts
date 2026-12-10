export const MONTHS = [
  "Gennaio",
  "Febbraio",
  "Marzo",
  "Aprile",
  "Maggio",
  "Giugno",
  "Luglio",
  "Agosto",
  "Settembre",
  "Ottobre",
  "Novembre",
  "Dicembre",
];

export const MONTHS_SHORT = [
  "gen",
  "feb",
  "mar",
  "apr",
  "mag",
  "giu",
  "lug",
  "ago",
  "set",
  "ott",
  "nov",
  "dic",
];

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** separatore delle migliaia all'italiana, senza dipendere dai dati ICU del browser */
function groupThousands(value: string): string {
  const [integer, decimals] = value.split(",");
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return decimals ? `${grouped},${decimals}` : grouped;
}

export function formatNumber(n: number): string {
  return groupThousands(String(Math.round(n)));
}

export function formatKm(km: number): string {
  return `${formatNumber(km)} km`;
}

export function formatDate(ts: number): string {
  const d = new Date(ts);
  return `${pad(d.getDate())} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatLongDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getDate()} ${MONTHS[d.getMonth()].toLowerCase()} ${d.getFullYear()}`;
}

export function formatTime(ts: number): string {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatDuration(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / 60000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;
  if (hours < 24) return restMinutes ? `${hours} h ${restMinutes} min` : `${hours} h`;
  const days = Math.floor(hours / 24);
  const restHours = hours % 24;
  return restHours ? `${days} g ${restHours} h` : `${days} g`;
}

export function localDateKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function rangeForFilter(year: number | "all", month: number | "all"): { start: number; end: number } {
  if (year === "all") return { start: 0, end: Number.MAX_SAFE_INTEGER };
  if (month === "all") {
    return { start: new Date(year, 0, 1).getTime(), end: new Date(year + 1, 0, 1).getTime() };
  }
  return { start: new Date(year, month, 1).getTime(), end: new Date(year, month + 1, 1).getTime() };
}

export function yearsInRange(range: { start: number; end: number } | null): number[] {
  if (!range) return [];
  const first = new Date(range.start).getFullYear();
  const last = new Date(range.end).getFullYear();
  const out: number[] = [];
  for (let y = last; y >= first; y--) out.push(y);
  return out;
}
