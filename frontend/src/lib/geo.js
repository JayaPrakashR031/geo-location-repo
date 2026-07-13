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
