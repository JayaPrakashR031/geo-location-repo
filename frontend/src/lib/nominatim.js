// Nominatim (OpenStreetMap) search helper.
// Docs: https://nominatim.org/release-docs/latest/api/Search/
const BASE = "https://nominatim.openstreetmap.org";

export async function searchPlaces(query, { limit = 8 } = {}) {
  if (!query || query.trim().length < 2) return [];
  const url = new URL(`${BASE}/search`);
  url.searchParams.set("q", query);
  url.searchParams.set("format", "json");
  url.searchParams.set("polygon_geojson", "1");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("limit", String(limit));
  const res = await fetch(url.toString(), {
    headers: { "Accept-Language": "en" },
  });
  if (!res.ok) throw new Error("Search failed");
  return res.json();
}

// Convert a nominatim result's geojson into a normalized Polygon
// Returns { geometry, latlngs } where latlngs is [[lat, lng], ...] for editing.
export function normalizePolygon(geojson) {
  if (!geojson) return null;
  const t = geojson.type;
  if (t === "Polygon") {
    const ring = geojson.coordinates?.[0] || [];
    return {
      geometry: { type: "Polygon", coordinates: [ring] },
      latlngs: ring.map(([lng, lat]) => [lat, lng]),
    };
  }
  if (t === "MultiPolygon") {
    // Use the largest ring (by point count) as the editable boundary
    let best = [];
    for (const poly of geojson.coordinates) {
      const ring = poly?.[0] || [];
      if (ring.length > best.length) best = ring;
    }
    return {
      geometry: { type: "Polygon", coordinates: [best] },
      latlngs: best.map(([lng, lat]) => [lat, lng]),
    };
  }
  return null;
}

export function latlngsToGeoJSON(latlngs) {
  const coords = latlngs.map(([lat, lng]) => [lng, lat]);
  // close the ring
  if (
    coords.length > 0 &&
    (coords[0][0] !== coords[coords.length - 1][0] ||
      coords[0][1] !== coords[coords.length - 1][1])
  ) {
    coords.push([coords[0][0], coords[0][1]]);
  }
  return {
    type: "Feature",
    properties: {},
    geometry: {
      type: "Polygon",
      coordinates: [coords],
    },
  };
}

export function geoJSONToLatLngs(feature) {
  const geom = feature?.geometry || feature;
  if (!geom) return [];
  if (geom.type === "Polygon") {
    const ring = geom.coordinates?.[0] || [];
    // drop closing duplicate for editing
    const trimmed =
      ring.length > 1 &&
      ring[0][0] === ring[ring.length - 1][0] &&
      ring[0][1] === ring[ring.length - 1][1]
        ? ring.slice(0, -1)
        : ring;
    return trimmed.map(([lng, lat]) => [lat, lng]);
  }
  return [];
}
