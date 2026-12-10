export type ParsedPoint = {
  lat: number;
  lon: number;
  /** epoch milliseconds */
  t: number;
};

export type ParsedStop = {
  lat: number;
  lon: number;
  /** epoch milliseconds */
  start: number;
  end: number;
  /** nome del luogo, quando il file lo contiene */
  name?: string;
  placeId?: string;
  source: "visit" | "cluster";
};

export type ParseResult = {
  /** etichetta del formato riconosciuto */
  format: string;
  stops: ParsedStop[];
  /** traccia grezza (sotto-campionata per la mappa) */
  points: ParsedPoint[];
  /** numero di punti grezzi trovati prima del sotto-campionamento */
  pointCount: number;
  kmTotal: number;
  kmByDay: Record<string, number>;
  daysTracked: number;
  range: { start: number; end: number } | null;
};

export type GeoInfo = {
  country?: string;
  countryCode?: string;
  region?: string;
  province?: string;
  city?: string;
  displayName?: string;
  /** epoch ms della risposta (o della cache) */
  at?: number;
};

export type Stop = ParsedStop & {
  /** chiave di cache geocodifica (coordinate arrotondate) */
  ck: string;
  geo?: GeoInfo;
};

export type Dataset = {
  v: 1;
  createdAt: number;
  fileName: string;
  format: string;
  stops: Stop[];
  points: ParsedPoint[];
  pointCount: number;
  kmTotal: number;
  kmByDay: Record<string, number>;
  daysTracked: number;
  range: { start: number; end: number } | null;
};
