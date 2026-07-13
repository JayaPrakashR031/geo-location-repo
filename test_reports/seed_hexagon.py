"""Seed a hexagon-shaped (6-vertex) boundary for iteration_4 testing.
Creates 'TEST Hexagon' with a 6-point polygon so /editor/{id} loads
with 6 CoordinateRow entries (7 coords in GeoJSON due to closing point).
Idempotent.
"""
import os
import json
import requests

BASE = os.environ.get(
    "REACT_APP_BACKEND_URL", "https://custom-geo-mapper.preview.emergentagent.com"
).rstrip("/")


def close_ring(coords):
    if coords[0] != coords[-1]:
        coords = coords + [coords[0]]
    return coords


def as_feature(coords):
    return {
        "type": "Feature",
        "properties": {},
        "geometry": {"type": "Polygon", "coordinates": [close_ring(coords)]},
    }


def cleanup():
    r = requests.get(f"{BASE}/api/locations")
    r.raise_for_status()
    for loc in r.json():
        if loc.get("name", "").startswith("TEST "):
            requests.delete(f"{BASE}/api/locations/{loc['id']}")


def seed():
    cleanup()
    # 6 vertices around (48.85, 2.35) — Paris center
    hexagon = as_feature([
        [2.30, 48.83],
        [2.40, 48.83],
        [2.45, 48.87],
        [2.40, 48.91],
        [2.30, 48.91],
        [2.25, 48.87],
    ])
    payload = {
        "name": "TEST Hexagon",
        "color": "#FF3B30",
        "geojson": hexagon,
        "source": "custom",
    }
    r = requests.post(f"{BASE}/api/locations", json=payload)
    r.raise_for_status()
    created = r.json()
    print(json.dumps({"id": created["id"], "name": created["name"]}))
    return created["id"]


if __name__ == "__main__":
    seed()
