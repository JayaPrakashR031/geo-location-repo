import { memo, useEffect, useMemo, useRef } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Polygon,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";

// icon cache — key by "color|label|dim|shape"
const iconCache = new Map();
function getIcon(color, label, dim = 22, shape = "circle") {
  const key = `${color}|${label}|${dim}|${shape}`;
  let icon = iconCache.get(key);
  if (icon) return icon;
  const rounded = shape === "square" ? "4px" : "9999px";
  const html = label
    ? `<div class="custom-marker" style="background:${color};width:${dim}px;height:${dim}px;border-radius:${rounded}">${label}</div>`
    : `<div class="custom-marker" style="background:${color};width:${dim}px;height:${dim}px;border-radius:${rounded}"></div>`;
  icon = L.divIcon({
    className: "custom-marker-wrap",
    html,
    iconSize: [dim, dim],
    iconAnchor: [dim / 2, dim / 2],
  });
  iconCache.set(key, icon);
  return icon;
}

function landmarkIcon(color = "#111", label = "") {
  const key = `lm|${color}|${label}`;
  let icon = iconCache.get(key);
  if (icon) return icon;
  const html = `
    <div style="position:relative;transform:translate(-50%,-100%);">
      <div style="width:0;height:0;border-left:8px solid transparent;border-right:8px solid transparent;border-top:10px solid ${color};position:absolute;left:50%;bottom:-4px;transform:translateX(-50%);"></div>
      <div style="background:${color};color:#fff;border:2px solid #09090b;border-radius:9999px;padding:2px 8px;font-family:'JetBrains Mono',monospace;font-size:10px;font-weight:600;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,.25);">${label || "•"}</div>
    </div>
  `;
  icon = L.divIcon({
    className: "landmark-marker-wrap",
    html,
    iconSize: [1, 1],
    iconAnchor: [0, 0],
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
  }, [map, onReady]);
  return null;
}

export function MapClickHandler({ onClick }) {
  useMapEvents({
    click: (e) => onClick?.(e.latlng.lat, e.latlng.lng),
  });
  return null;
}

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

// Landmark pin. Draggable optional. Shows a name label.
export const LandmarkPin = memo(function LandmarkPin({
  id,
  lat,
  lng,
  name,
  color = "#111",
  draggable = false,
  onDrag,
  onClick,
}) {
  return (
    <Marker
      position={[lat, lng]}
      draggable={draggable}
      icon={landmarkIcon(color, name || "•")}
      eventHandlers={{
        ...(draggable && onDrag
          ? {
              dragend: (e) => {
                const ll = e.target.getLatLng();
                onDrag(id, ll.lat, ll.lng);
              },
            }
          : {}),
        ...(onClick ? { click: () => onClick(id) } : {}),
      }}
    />
  );
});

// Renders a separate polygon overlay (e.g., another boundary shown as reference).
export function BoundaryOverlay({ latlngs, color = "#888", opacity = 0.15 }) {
  if (!latlngs || latlngs.length < 3) return null;
  return (
    <Polygon
      positions={latlngs}
      pathOptions={{
        color,
        weight: 2,
        dashArray: "4,4",
        fillColor: color,
        fillOpacity: opacity,
      }}
    />
  );
}

export function BoundaryMap({
  points = null,
  latlngs = null,
  color = "#007AFF",
  draggableMarkers = false,
  onMarkerDrag,
  onMapReady,
  initialCenter = [20, 0],
  initialZoom = 2,
  className = "",
  onMapClick,
  fitBounds = true,
  children,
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
        {children}
        {onMapClick && <MapClickHandler onClick={onMapClick} />}
        {fitBounds && <FitBoundsOnce latlngs={positions} />}
        <MapReadyHandler onReady={onMapReady} />
      </MapContainer>
    </div>
  );
}
