"""Seed 3 boundaries for iteration_2 frontend testing.
- 'TEST Paris Box' — a large rectangle around Paris center (used to test
  in-boundary search + kebab menu + label/input toggle on an existing boundary).
- 'TEST Alpha' and 'TEST Beta' — tiny triangles used to test multi-select
  + bulk delete on the home page.
Run this before running the Playwright suite. Idempotent: it deletes any
existing TEST_ prefixed boundaries first.
"""
import os
import sys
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

    # Paris bbox (lng, lat) approx: 2.22..2.47, 48.81..48.90
    paris = as_feature(
        [
            [2.22, 48.81],
            [2.47, 48.81],
            [2.47, 48.90],
            [2.22, 48.90],
        ]
    )
    alpha = as_feature([[10.0, 10.0], [10.5, 10.0], [10.25, 10.5]])
    beta = as_feature([[20.0, 20.0], [20.5, 20.0], [20.25, 20.5]])

    payloads = [
        {"name": "TEST Paris Box", "color": "#FF3B30", "geojson": paris, "source": "custom"},
        {"name": "TEST Alpha", "color": "#34C759", "geojson": alpha, "source": "custom"},
        {"name": "TEST Beta", "color": "#007AFF", "geojson": beta, "source": "custom"},
    ]

    created = []
    for p in payloads:
        r = requests.post(f"{BASE}/api/locations", json=p)
        r.raise_for_status()
        created.append(r.json())
    print(json.dumps([{"id": c["id"], "name": c["name"]} for c in created], indent=2))


if __name__ == "__main__":
    seed()
