import { useEffect, useRef } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Polygon,
  useMap,
} from "react-leaflet";
import L from "leaflet";

function makeDivIcon(color, index) {
  return L.divIcon({
    className: "custom-marker-wrap",
    html: `<div class="custom-marker" style="background:${color};width:22px;height:22px;">${index + 1}</div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });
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

export function BoundaryMap({
  latlngs,
  color = "#007AFF",
  draggableMarkers = false,
  onMarkerDrag,
  onMapReady,
  initialCenter = [20, 0],
  initialZoom = 2,
  className = "",
  refitKey,
}) {
  return (
    <div className={className} data-testid="boundary-map">
      <MapContainer
        center={initialCenter}
        zoom={initialZoom}
        scrollWheelZoom
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://osm.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {latlngs.length >= 3 && (
          <Polygon
            positions={latlngs}
            pathOptions={{
              color,
              weight: 3,
              fillColor: color,
              fillOpacity: 0.18,
            }}
          />
        )}
        {latlngs.map((pt, i) => (
          <Marker
            key={`${i}-${pt[0]}-${pt[1]}`}
            position={pt}
            draggable={draggableMarkers}
            icon={makeDivIcon(color, i)}
            eventHandlers={
              draggableMarkers && onMarkerDrag
                ? {
                    dragend: (e) => {
                      const ll = e.target.getLatLng();
                      onMarkerDrag(i, ll.lat, ll.lng);
                    },
                  }
                : {}
            }
          />
        ))}
        <FitBoundsOnce latlngs={refitKey ? [] : latlngs} />
        <MapReadyHandler onReady={onMapReady} />
      </MapContainer>
    </div>
  );
}
