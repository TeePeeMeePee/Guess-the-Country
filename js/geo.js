// Geography helpers: sphere maths and the border-to-border distance between countries.
// Uses the global `d3` (loaded in index.html).
import { EARTH_RADIUS_KM } from './config.js';

const RAD = Math.PI / 180;

/** All polygons of a GeoJSON feature as an array of rings-arrays. */
export function polygonsOf(feature) {
  const g = feature.geometry;
  if (!g) return [];
  return g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
}

/**
 * Turns every border vertex of a feature into a 3D unit vector, plus a bounding "cap"
 * (centre direction and angular radius) used to skip far-away vertices quickly.
 */
export function toUnitVectors(feature) {
  const polys = polygonsOf(feature);
  let n = 0;
  polys.forEach(p => p.forEach(r => { n += r.length; }));
  const xyz = new Float64Array(n * 3);
  let j = 0, sx = 0, sy = 0, sz = 0;
  for (const p of polys) for (const r of p) for (const [lon, lat] of r) {
    const l = lon * RAD, t = lat * RAD, ct = Math.cos(t);
    const x = ct * Math.cos(l), y = ct * Math.sin(l), z = Math.sin(t);
    xyz[j++] = x; xyz[j++] = y; xyz[j++] = z;
    sx += x; sy += y; sz += z;
  }
  const len = Math.hypot(sx, sy, sz);
  let center = [1, 0, 0], radius = Math.PI;
  if (len > 1e-6 * n) {
    center = [sx / len, sy / len, sz / len];
    radius = 0;
    for (let k = 0; k < n; k++) {
      const d = xyz[3 * k] * center[0] + xyz[3 * k + 1] * center[1] + xyz[3 * k + 2] * center[2];
      radius = Math.max(radius, Math.acos(Math.max(-1, Math.min(1, d))));
    }
  }
  return { xyz, n, center, radius };
}

/** [lon, lat] to fly the globe to: the centroid of the largest polygon (so France centres on Europe, not Guiana). */
export function anchorOf(feature) {
  const polys = polygonsOf(feature);
  let anchor = d3.geoCentroid(feature), best = -1;
  if (polys.length > 1) {
    for (const p of polys) {
      const poly = { type: 'Polygon', coordinates: p }, a = d3.geoArea(poly);
      if (a > best) { best = a; anchor = d3.geoCentroid(poly); }
    }
  }
  return anchor;
}

export const areaKm2 = feature => d3.geoArea(feature) * EARTH_RADIUS_KM * EARTH_RADIUS_KM;

/**
 * Shortest distance in km between the borders of two shapes made by toUnitVectors().
 * Returns 0 when `touching` is true (countries share a border).
 */
export function borderDistanceKm(shapeA, shapeB, touching = false) {
  if (touching || shapeA === shapeB) return 0;
  // Iterate over the shape with the wider cap, prune with the narrower one.
  let A = shapeA, B = shapeB;
  if (A.radius < B.radius) [A, B] = [B, A];
  const ax = A.xyz, bx = B.xyz, [cx, cy, cz] = B.center, rB = B.radius;
  let best = -1;
  // Coarse pass on a sample of vertices gives a good first guess to prune with.
  const sa = Math.max(1, Math.floor(A.n / 150)), sb = Math.max(1, Math.floor(B.n / 150));
  for (let i = 0; i < A.n; i += sa) {
    const x = ax[3 * i], y = ax[3 * i + 1], z = ax[3 * i + 2];
    for (let j = 0; j < B.n; j += sb) {
      const d = x * bx[3 * j] + y * bx[3 * j + 1] + z * bx[3 * j + 2];
      if (d > best) best = d;
    }
  }
  let bestAngle = Math.acos(Math.min(1, best));
  // Exact pass, skipping vertices that cannot beat the current best.
  for (let i = 0; i < A.n; i++) {
    const x = ax[3 * i], y = ax[3 * i + 1], z = ax[3 * i + 2];
    if (Math.acos(Math.max(-1, Math.min(1, x * cx + y * cy + z * cz))) - rB > bestAngle) continue;
    for (let j = 0; j < B.n; j++) {
      const d = x * bx[3 * j] + y * bx[3 * j + 1] + z * bx[3 * j + 2];
      if (d > best) best = d;
    }
    bestAngle = Math.acos(Math.min(1, best));
  }
  return bestAngle * EARTH_RADIUS_KM;
}
