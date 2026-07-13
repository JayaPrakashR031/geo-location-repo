// Simple geo helpers. No external deps for speed.

// pt: [lng, lat]; ring: [[lng, lat], ...]  (closed or open ring is fine)
export function pointInPolygon(pt, ring) {
  if (!ring || ring.length < 3) return false;
  const [x, y] = pt;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const denom = yj - yi || 1e-12;
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / denom + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

// latlngs: [[lat, lng], ...] -> ring [[lng, lat], ...]
export function latlngsToRing(latlngs) {
  return latlngs.map(([lat, lng]) => [lng, lat]);
}

// bbox = [minLng, minLat, maxLng, maxLat]
export function ringBBox(ring) {
  let minLng = Infinity,
    minLat = Infinity,
    maxLng = -Infinity,
    maxLat = -Infinity;
  for (const [lng, lat] of ring) {
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  return [minLng, minLat, maxLng, maxLat];
}

// Spherical polygon area (square meters). latlngs = [[lat, lng], ...] (open ring OK)
export function polygonAreaSqm(latlngs) {
  if (!latlngs || latlngs.length < 3) return 0;
  const R = 6378137; // WGS84 mean radius in meters
  const rad = (d) => (d * Math.PI) / 180;
  let area = 0;
  const n = latlngs.length;
  for (let i = 0; i < n; i++) {
    const [lat1, lng1] = latlngs[i];
    const [lat2, lng2] = latlngs[(i + 1) % n];
    area += rad(lng2 - lng1) * (2 + Math.sin(rad(lat1)) + Math.sin(rad(lat2)));
  }
  return Math.abs((area * R * R) / 2);
}

export function formatArea(sqm) {
  if (!Number.isFinite(sqm) || sqm <= 0) return "0 m²";
  if (sqm < 10000) return `${Math.round(sqm)} m²`;
  const sqkm = sqm / 1e6;
  if (sqkm < 1) return `${(sqm / 10000).toFixed(2)} ha`;
  return `${sqkm.toFixed(2)} km²`;
}

// Minimum area threshold below which a shape should be a landmark, not a boundary.
// 10,000 m² = 1 hectare (~100m x 100m block).
export const MIN_BOUNDARY_AREA_SQM = 10000;
