import { memo, useEffect, useMemo, useRef } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Polygon,
  useMap,
} from "react-leaflet";
import L from "leaflet";

// icon cache — key by "color|label|dim"
const iconCache = new Map();
function getIcon(color, label, dim = 22) {
  const key = `${color}|${label}|${dim}`;
  let icon = iconCache.get(key);
  if (icon) return icon;
  const html = label
    ? `<div class="custom-marker" style="background:${color};width:${dim}px;height:${dim}px;">${label}</div>`
    : `<div class="custom-marker" style="background:${color};width:${dim}px;height:${dim}px;"></div>`;
  icon = L.divIcon({
    className: "custom-marker-wrap",
    html,
    iconSize: [dim, dim],
    iconAnchor: [dim / 2, dim / 2],
  });
  iconCache.set(key, icon);
  return icon;
}

function FitBoundsOnce({ latlngs }) {
  const map = useMap();
  const didFit = useRef(false);
  useEffect(() => {
    if (didFit.current) return;
    if (!latlngs || latlngs.length === 0) return;
    const bounds = L.latLngBounds(latlngs);
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [30, 30] });
      didFit.current = true;
    }
  }, [latlngs, map]);
  return null;
}

function MapReadyHandler({ onReady }) {
  const map = useMap();
  useEffect(() => {
    if (onReady) onReady(map);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);
  return null;
}

// Memo'd marker so dragging one point doesn't remount others
const PointMarker = memo(
  function PointMarker({ id, lat, lng, label, color, draggable, onDrag, dim }) {
    return (
      <Marker
        position={[lat, lng]}
        draggable={draggable}
        icon={getIcon(color, label, dim)}
        eventHandlers={
          draggable && onDrag
            ? {
                dragend: (e) => {
                  const ll = e.target.getLatLng();
                  onDrag(id, ll.lat, ll.lng);
                },
              }
            : {}
        }
      />
    );
  },
  (prev, next) =>
    prev.lat === next.lat &&
    prev.lng === next.lng &&
    prev.label === next.label &&
    prev.color === next.color &&
    prev.draggable === next.draggable &&
    prev.dim === next.dim,
);

export function BoundaryMap({
  points = null, // [{id, lat, lng}] — preferred for perf (stable keys)
  latlngs = null, // fallback [[lat, lng], ...]
  color = "#007AFF",
  draggableMarkers = false,
  onMarkerDrag, // (id, lat, lng)
  onMapReady,
  initialCenter = [20, 0],
  initialZoom = 2,
  className = "",
}) {
  const effectivePoints = useMemo(() => {
    if (points) return points;
    if (latlngs) return latlngs.map((p, i) => ({ id: `x-${i}`, lat: p[0], lng: p[1] }));
    return [];
  }, [points, latlngs]);

  const positions = useMemo(
    () => effectivePoints.map((p) => [p.lat, p.lng]),
    [effectivePoints],
  );

  // Large-count optimization: drop the number label; use smaller marker
  const isLarge = effectivePoints.length > 200;
  const dim = isLarge ? 14 : 22;

  return (
    <div className={className} data-testid="boundary-map">
      <MapContainer
        center={initialCenter}
        zoom={initialZoom}
        scrollWheelZoom
        preferCanvas
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://osm.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {positions.length >= 3 && (
          <Polygon
            positions={positions}
            pathOptions={{
              color,
              weight: 3,
              fillColor: color,
              fillOpacity: 0.18,
            }}
          />
        )}
        {effectivePoints.map((p, i) => (
          <PointMarker
            key={p.id}
            id={p.id}
            lat={p.lat}
            lng={p.lng}
            label={isLarge ? "" : String(i + 1)}
            color={color}
            draggable={draggableMarkers}
            onDrag={onMarkerDrag}
            dim={dim}
          />
        ))}
        <FitBoundsOnce latlngs={positions} />
        <MapReadyHandler onReady={onMapReady} />
      </MapContainer>
    </div>
  );
}
