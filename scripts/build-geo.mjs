/**
 * Genera i confini usati dalle mappe (Mondo e Italia).
 *
 * Sorgenti:
 * - Natural Earth 110m (paesi) — pubblico dominio
 * - geojson-italy (regioni e province) — CC-BY 4.0, ISTAT
 *
 * Uso: node scripts/build-geo.mjs /tmp/geo
 * Il risultato va in public/geo/*.json (file statici, compressi dal server).
 */
import fs from "node:fs";
import path from "node:path";

const src = process.argv[2] ?? "/tmp/geo";
const out = path.join(process.cwd(), "public", "geo");

const CONTINENTS = {
  Europe: "Europa",
  Asia: "Asia",
  Africa: "Africa",
  "North America": "America del Nord",
  "South America": "America del Sud",
  Oceania: "Oceania",
  Antarctica: "Antartide",
  "Seven seas (open ocean)": "Oceano",
};

function distToSegment(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  if (dx === 0 && dy === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy);
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** Ramer–Douglas–Peucker: toglie i punti che non cambiano la forma */
function simplify(points, epsilon) {
  if (points.length < 4) return points;
  let maxDist = 0;
  let index = 0;
  const first = points[0];
  const last = points[points.length - 1];
  for (let i = 1; i < points.length - 1; i++) {
    const d = distToSegment(points[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }
  if (maxDist <= epsilon) return [first, last];
  const left = simplify(points.slice(0, index + 1), epsilon);
  const right = simplify(points.slice(index), epsilon);
  return left.slice(0, -1).concat(right);
}

function round(points, decimals) {
  const factor = 10 ** decimals;
  return points.map(([lon, lat]) => [Math.round(lon * factor) / factor, Math.round(lat * factor) / factor]);
}

function simplifyRing(ring, epsilon, decimals) {
  const closed = ring.length > 2 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1];
  const body = closed ? ring.slice(0, -1) : ring;
  if (body.length <= 4) return closed ? [...round(body, decimals), round(body, decimals)[0]] : round(body, decimals);
  const simplified = simplify(body, epsilon);
  if (simplified.length < 4) return closed ? [...round(body, decimals), round(body, decimals)[0]] : round(body, decimals);
  const rounded = round(simplified, decimals);
  if (closed) rounded.push(rounded[0]);
  return rounded;
}

function simplifyGeometry(geometry, epsilon, decimals) {
  if (!geometry) return null;
  if (geometry.type === "Polygon") {
    return { type: "Polygon", coordinates: geometry.coordinates.map((ring) => simplifyRing(ring, epsilon, decimals)) };
  }
  if (geometry.type === "MultiPolygon") {
    return {
      type: "MultiPolygon",
      coordinates: geometry.coordinates.map((polygon) =>
        polygon.map((ring) => simplifyRing(ring, epsilon, decimals)),
      ),
    };
  }
  return geometry;
}

function write(name, features) {
  const file = path.join(out, name);
  fs.writeFileSync(file, JSON.stringify({ type: "FeatureCollection", features }));
  const bytes = fs.statSync(file).size;
  console.log(`${name}: ${features.length} aree, ${(bytes / 1024 / 1024).toFixed(2)} MB`);
}

fs.mkdirSync(out, { recursive: true });

/* ------------------------------- paesi ---------------------------------- */

const countries = JSON.parse(fs.readFileSync(path.join(src, "countries.geojson"), "utf8"));
const countryFeatures = countries.features
  .map((feature) => {
    const p = feature.properties;
    const a2 = [p.ISO_A2, p.ISO_A2_EH, p.POSTAL].find((code) => code && code !== "-99" && /^[A-Z]{2}$/.test(code));
    if (!a2) return null;
    return {
      type: "Feature",
      properties: {
        a2,
        name: p.NAME_IT || p.NAME || p.ADMIN,
        nameEn: p.NAME,
        continent: CONTINENTS[p.CONTINENT] ?? p.CONTINENT,
      },
      geometry: simplifyGeometry(feature.geometry, 0.02, 2),
    };
  })
  .filter(Boolean);

write("countries.json", countryFeatures);

// mappa codice paese → continente, usata dal passaporto senza scaricare i confini
const continents = Object.fromEntries(countryFeatures.map((feature) => [feature.properties.a2, feature.properties.continent]));
fs.writeFileSync(path.join(process.cwd(), "lib", "continents.json"), JSON.stringify(continents));
console.log(`continenti: ${Object.keys(continents).length} paesi`);

/* ------------------------------- italia --------------------------------- */

const regions = JSON.parse(fs.readFileSync(path.join(src, "regions.geojson"), "utf8"));
write(
  "regions.json",
  regions.features.map((feature) => ({
    type: "Feature",
    properties: {
      name: feature.properties.reg_name,
      code: feature.properties.reg_iso_3166_2,
    },
    geometry: simplifyGeometry(feature.geometry, 0.002, 3),
  })),
);

const provinces = JSON.parse(fs.readFileSync(path.join(src, "provinces.geojson"), "utf8"));
write(
  "provinces.json",
  provinces.features.map((feature) => ({
    type: "Feature",
    properties: {
      name: feature.properties.prov_name,
      code: feature.properties.prov_iso_3166_2,
      region: feature.properties.reg_name,
      kind: feature.properties.prov_tipo_uts,
    },
    geometry: simplifyGeometry(feature.geometry, 0.004, 3),
  })),
);
