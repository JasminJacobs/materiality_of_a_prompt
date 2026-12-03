"use strict";
// =============================================================================
// Coordinates
//
// Three systems are in play:
//   LV95      Swiss national grid in metres: E (east) ≈ 2'480'000–2'840'000, N (north) ≈ 1'070'000–1'300'000
//   WGS84     longitude / latitude in degrees, written [lon, lat]
//   world     the map's own flat space in km, used for drawing. Equirectangular
//             projection at 46.5° N; y points down, like the screen.
// =============================================================================

// swisstopo approximate formulas (accurate to about 1 m)
function lv95ToWgs(E, N) {
  const y = (E - 2600000) / 1e6, x = (N - 1200000) / 1e6;
  const lam = 2.6779094 + 4.728982 * y + 0.791484 * y * x + 0.1306 * y * x * x - 0.0436 * y * y * y;
  const phi = 16.9023892 + 3.238272 * x - 0.270978 * y * y - 0.002528 * x * x - 0.0447 * y * y * x - 0.0140 * x * x * x;
  return [lam * 100 / 36, phi * 100 / 36];
}

function wgsToLv95(lon, lat) {
  const p = (lat * 3600 - 169028.66) / 10000, l = (lon * 3600 - 26782.5) / 10000;
  const E = 2600072.37 + 211455.93 * l - 10938.51 * l * p - 0.36 * l * p * p - 44.54 * l * l * l;
  const N = 1200147.07 + 308807.95 * p + 3745.25 * l * l + 76.63 * p * p - 194.56 * l * l * p + 119.79 * p * p * p;
  return [E, N];
}

// great-circle distance in km between two [lon, lat] points
function haversine(a, b) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad, dLon = (b[0] - a[0]) * rad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

// ---- world space ----
const KM_PER_DEG_LON = 111.32 * Math.cos(46.5 * Math.PI / 180);
const KM_PER_DEG_LAT = 110.57;

const wgsToWorld = ll => [ll[0] * KM_PER_DEG_LON, -ll[1] * KM_PER_DEG_LAT];
const worldToWgs = w => [w[0] / KM_PER_DEG_LON, -w[1] / KM_PER_DEG_LAT];

// LV95 is mapped into world space with an affine fit, so the 250 m grid stays a clean grid.
// LV95_ORIGIN is the LV95 point (2'600'000, 1'200'000); LV95_EAST / LV95_NORTH are one metre east / north.
const LV95_ORIGIN = wgsToWorld(lv95ToWgs(2600000, 1200000));
const LV95_EAST = (() => { const p = wgsToWorld(lv95ToWgs(2700000, 1200000)); return [(p[0] - LV95_ORIGIN[0]) / 1e5, (p[1] - LV95_ORIGIN[1]) / 1e5]; })();
const LV95_NORTH = (() => { const p = wgsToWorld(lv95ToWgs(2600000, 1300000)); return [(p[0] - LV95_ORIGIN[0]) / 1e5, (p[1] - LV95_ORIGIN[1]) / 1e5]; })();
const LV95_DET = LV95_EAST[0] * LV95_NORTH[1] - LV95_EAST[1] * LV95_NORTH[0];

function lv95ToWorld(E, N) {
  const e = E - 2.6e6, n = N - 1.2e6;
  return [LV95_ORIGIN[0] + e * LV95_EAST[0] + n * LV95_NORTH[0],
          LV95_ORIGIN[1] + e * LV95_EAST[1] + n * LV95_NORTH[1]];
}

function worldToLv95(w) {
  const x = w[0] - LV95_ORIGIN[0], y = w[1] - LV95_ORIGIN[1];
  return [2.6e6 + (x * LV95_NORTH[1] - y * LV95_NORTH[0]) / LV95_DET,
          1.2e6 + (y * LV95_EAST[0] - x * LV95_EAST[1]) / LV95_DET];
}

// a [lon, lat] point inside Switzerland, placed through the LV95 fit so it sits on the grid
const swissWgsToWorld = ll => lv95ToWorld(...wgsToLv95(ll[0], ll[1]));

// cumulative length along a polyline: cum[i] = length from pts[0] to pts[i]
function cumulativeLength(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return cum;
}

// the first fraction f (0–1) of a polyline, by length
function partialLine(pts, cum, f) {
  const L = cum[cum.length - 1] * f;
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    if (cum[i] <= L) { out.push(pts[i]); continue; }
    const seg = cum[i] - cum[i - 1], u = seg ? (L - cum[i - 1]) / seg : 0;
    out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * u]);
    break;
  }
  return out;
}
const lineUpTo = (pts, f) => partialLine(pts, cumulativeLength(pts), f);
const pointAt = (pts, f) => { const p = lineUpTo(pts, f); return p[p.length - 1]; };

const clamp01 = t => Math.max(0, Math.min(1, t));
