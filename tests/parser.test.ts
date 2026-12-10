import { describe, expect, it } from "vitest";
import { clusterPoints, detectFormat, estimateKm, parseTimeline } from "../lib/parser";
import { geoKey, haversine } from "../lib/geo";

describe("formato 1: esportazione del telefono (array di segmenti)", () => {
  const phone = [
    {
      startTime: "2024-03-01T08:00:00Z",
      endTime: "2024-03-01T09:15:00Z",
      visit: { topCandidate: { placeId: "pid-1", placeLocation: "geo:41.8902,12.4922" } },
    },
    {
      startTime: "2024-03-01T09:30:00Z",
      endTime: "2024-03-01T10:10:00Z",
      activity: {
        start: { latLng: "41.8902°, 12.4922°" },
        end: { latLng: "45.4642°, 9.1900°" },
        topCandidate: { type: "FLYING" },
      },
    },
    {
      startTime: "2024-03-01T10:10:00Z",
      endTime: "2024-03-01T10:12:00Z",
      timelinePath: [
        { point: "45.4642°, 9.1900°", time: "2024-03-01T10:10:00Z" },
        { point: "45.4643°, 9.1902°", time: "2024-03-01T10:12:00Z" },
      ],
    },
  ];

  it("riconosce il formato e legge la visita", () => {
    const result = parseTimeline(phone);
    expect(result.format).toContain("telefono");
    expect(result.stops).toHaveLength(1);
    expect(result.stops[0].lat).toBeCloseTo(41.8902, 3);
    expect(result.stops[0].lon).toBeCloseTo(12.4922, 3);
    expect(result.stops[0].end - result.stops[0].start).toBe(75 * 60 * 1000);
  });

  it("legge i punti delle attività e della timelinePath", () => {
    const result = parseTimeline(phone);
    expect(result.pointCount).toBeGreaterThanOrEqual(4);
    expect(result.points.length).toBe(result.pointCount);
    // Roma → Milano in aereo: circa 477 km
    expect(result.kmTotal).toBeGreaterThan(400);
    expect(result.kmTotal).toBeLessThan(550);
  });
});

describe("formato 2a: semanticSegments con rawSignals", () => {
  const semantic = {
    semanticSegments: [
      {
        startTime: "2024-05-01T10:00:00Z",
        endTime: "2024-05-01T12:00:00Z",
        visit: { topCandidate: { placeLocation: "geo:48.8584,2.2945" } },
      },
      {
        startTime: "2024-05-01T12:00:00Z",
        endTime: "2024-05-01T13:30:00Z",
        activity: {
          start: { latLng: "48.8584°, 2.2945°" },
          end: { latLng: "48.8606°, 2.3376°" },
        },
      },
      {
        startTime: "2024-05-01T13:30:00Z",
        endTime: "2024-05-01T13:32:00Z",
        timelinePath: [
          { point: "48.8606°, 2.3376°", time: "2024-05-01T13:30:00Z" },
          { point: "48.8610°, 2.3380°", time: "2024-05-01T13:32:00Z" },
        ],
      },
    ],
    rawSignals: [
      { position: { LatLng: "48.86°, 2.33°" }, time: "2024-05-01T15:00:00Z" },
      { position: { latitudeE7: 488601000, longitudeE7: 23390000 }, time: "2024-05-01T15:10:00Z" },
    ],
  };

  it("riconosce semanticSegments e conta i punti", () => {
    const result = parseTimeline(semantic);
    expect(result.format).toContain("semanticSegments");
    expect(result.stops).toHaveLength(1);
    expect(result.stops[0].lat).toBeCloseTo(48.8584, 3);
    expect(result.pointCount).toBeGreaterThanOrEqual(6);
    expect(result.daysTracked).toBe(1);
  });
});

describe("formato 2b: Takeout con timelineObjects", () => {
  const takeout = {
    timelineObjects: [
      {
        placeVisit: {
          location: { latitudeE7: 418902000, longitudeE7: 124922000, name: "Colosseo" },
          duration: {
            startTimestamp: "2023-04-07T09:00:00.000Z",
            endTimestamp: "2023-04-07T10:30:00.000Z",
          },
        },
      },
      {
        activitySegment: {
          startLocation: { latitudeE7: 418902000, longitudeE7: 124922000 },
          endLocation: { latitudeE7: 454642000, longitudeE7: 91900000 },
          duration: {
            startTimestamp: "2023-04-07T11:00:00.000Z",
            endTimestamp: "2023-04-07T12:00:00.000Z",
          },
        },
      },
    ],
  };

  it("legge latitudeE7/longitudeE7 e il nome del luogo", () => {
    const result = parseTimeline(takeout);
    expect(result.format).toContain("Takeout");
    expect(result.stops).toHaveLength(1);
    expect(result.stops[0].name).toBe("Colosseo");
    expect(result.stops[0].lat).toBeCloseTo(41.8902, 3);
    expect(result.stops[0].lon).toBeCloseTo(12.4922, 3);
    expect(result.stops[0].end - result.stops[0].start).toBe(90 * 60 * 1000);
    expect(result.kmTotal).toBeGreaterThan(400);
  });
});

describe("formato 3: Records.json (punti grezzi)", () => {
  const base = Date.UTC(2023, 5, 1, 8, 0, 0);
  const records = Array.from({ length: 20 }, (_, index) => ({
    latitudeE7: 419020000,
    longitudeE7: 124920000,
    timestamp: base + index * 15 * 60 * 1000,
    accuracy: 12,
  }));

  it("raggruppa i punti in una sosta con la durata corretta", () => {
    expect(detectFormat(records)).toContain("Records.json");
    const result = parseTimeline(records);
    expect(result.stops).toHaveLength(1);
    const duration = result.stops[0].end - result.stops[0].start;
    expect(duration).toBe(19 * 15 * 60 * 1000);
    expect(result.pointCount).toBe(20);
    // tutti i punti sono nello stesso posto: nessun chilometro percorso
    expect(result.kmTotal).toBeLessThan(1);
  });

  it("riconosce i timestamp in secondi", () => {
    const inSeconds = records.map((record) => ({
      ...record,
      timestamp: Math.round(record.timestamp / 1000),
    }));
    const result = parseTimeline(inSeconds);
    expect(result.stops).toHaveLength(1);
    expect(new Date(result.stops[0].start).getUTCFullYear()).toBe(2023);
  });
});

describe("formato 4: Timeline Edits (segmenti con il periodo nel genitore)", () => {
  const edits = {
    timelineEdits: [
      {
        deviceId: "-287130455",
        inferredSemanticSegment: {
          startTime: "2026-12-03T13:27:22.950Z",
          endTime: "2026-12-03T17:00:00.000Z",
          startTimeTimezoneUtcOffsetMinutes: 60,
          segment: {
            visit: {
              topCandidate: {
                placeId: "ChIJPRgrhbk0f0cRtDtHq4vLyIA",
                placeLocation: { latE7: 456158917, lngE7: 115129936 },
              },
            },
          },
        },
      },
      {
        deviceId: "-287130455",
        rawSignal: {
          signal: {
            position: {
              point: { latE7: 456159093, lngE7: 115126998 },
              timestamp: "2026-12-03T17:10:00.000Z",
            },
          },
        },
      },
    ],
  };

  it("usa il periodo del genitore e legge point: { latE7, lngE7 }", () => {
    expect(detectFormat(edits)).toContain("Timeline Edits");
    const result = parseTimeline(edits);
    expect(result.stops).toHaveLength(1);
    expect(result.stops[0].lat).toBeCloseTo(45.6158917, 5);
    expect(result.stops[0].lon).toBeCloseTo(11.5129936, 5);
    expect(result.stops[0].end - result.stops[0].start).toBeGreaterThan(3 * 3600 * 1000);
    // un punto della visita e uno del segnale GPS
    expect(result.pointCount).toBe(2);
  });

  it("riconosce Settings.json e non inventa soste", () => {
    const settings = { deviceSettings: [{ devicePrettyName: "LLY-LX1" }], retentionWindowDays: 10 };
    expect(detectFormat(settings)).toContain("Impostazioni");
    expect(parseTimeline(settings).stops).toHaveLength(0);
  });
});

describe("clustering delle soste", () => {
  it("crea una sosta per ogni permanenza e ignora i passaggi", () => {
    const base = Date.UTC(2024, 0, 10, 7, 0, 0);
    const points = [
      // sosta A: 6 punti in 60 minuti
      ...Array.from({ length: 6 }, (_, i) => ({
        lat: 45.4642,
        lon: 9.19,
        t: base + i * 12 * 60 * 1000,
      })),
      // spostamento: punti lontani, 5 minuti a testa
      { lat: 45.47, lon: 9.2, t: base + 70 * 60 * 1000 },
      { lat: 45.48, lon: 9.21, t: base + 76 * 60 * 1000 },
      { lat: 45.49, lon: 9.22, t: base + 82 * 60 * 1000 },
      // sosta B: 5 punti in 40 minuti
      ...Array.from({ length: 5 }, (_, i) => ({
        lat: 45.5,
        lon: 9.23,
        t: base + (90 + i * 10) * 60 * 1000,
      })),
    ];

    const stops = clusterPoints(points);
    expect(stops).toHaveLength(2);
    expect(stops[0].lat).toBeCloseTo(45.4642, 2);
    expect(stops[1].lat).toBeCloseTo(45.5, 2);
    expect(stops[0].end - stops[0].start).toBe(60 * 60 * 1000);
  });

  it("non crea soste sotto i 10 minuti", () => {
    const base = Date.UTC(2024, 0, 10, 7, 0, 0);
    const points = Array.from({ length: 5 }, (_, i) => ({
      lat: 41.9,
      lon: 12.5,
      t: base + i * 60 * 1000,
    }));
    expect(clusterPoints(points)).toHaveLength(0);
  });
});

describe("utilità", () => {
  it("stima i km con la formula di Haversine", () => {
    const base = Date.UTC(2024, 0, 10, 7, 0, 0);
    const { total } = estimateKm([
      { lat: 45, lon: 9, t: base },
      { lat: 46, lon: 9, t: base + 2 * 60 * 60 * 1000 },
    ]);
    expect(total).toBeGreaterThan(110);
    expect(total).toBeLessThan(113);
  });

  it("scarta i salti impossibili", () => {
    const base = Date.UTC(2024, 0, 10, 7, 0, 0);
    const { total } = estimateKm([
      { lat: 45, lon: 9, t: base },
      { lat: -33, lon: 151, t: base + 60 * 1000 },
    ]);
    expect(total).toBe(0);
  });

  it("arrotonda le coordinate per la cache di geocodifica", () => {
    expect(geoKey(41.8902123, 12.4922456)).toBe("41.890,12.492");
    expect(geoKey(41.8904, 12.4921)).toBe("41.890,12.492");
    expect(haversine({ lat: 41.89, lon: 12.49 }, { lat: 41.89, lon: 12.49 })).toBe(0);
  });
});
