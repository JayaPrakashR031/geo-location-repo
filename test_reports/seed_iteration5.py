"""Seed data for iteration 5 frontend testing.

Creates two overlapping ~10km boundaries around Paris center (48.86, 2.35)
so that:
- Editor for boundary A shows boundary B in the 'Show existing' overlay
- A point placed near [48.86, 2.35] will be inside BOTH -> triggers overlap-choice-dialog
- A tiny below-threshold polygon centered there overlaps both -> area-warn-dialog gets 2 radios

Also creates a small pre-existing landmark on boundary B to sanity-check the landmark rendering.

Idempotent — cleans up any prior TEST5_ entries first.
"""
import os
import json
import sys
import requests

BASE = os.environ.get(
    "REACT_APP_BACKEND_URL", "https://custom-geo-mapper.preview.emergentagent.com"
).rstrip("/")


def close_ring(coords):
    return coords + [coords[0]] if coords[0] != coords[-1] else coords


def feature(coords):
    return {
        "type": "Feature",
        "properties": {},
        "geometry": {"type": "Polygon", "coordinates": [close_ring(coords)]},
    }


def cleanup():
    r = requests.get(f"{BASE}/api/locations", timeout=15)
    r.raise_for_status()
    for loc in r.json():
        if str(loc.get("name", "")).startswith("TEST5_"):
            requests.delete(f"{BASE}/api/locations/{loc['id']}", timeout=15)


def seed():
    cleanup()

    # Boundary A — hexagon around (48.86, 2.35), radius ~0.05 deg (~5km)
    a_coords = [
        [2.30, 48.83],
        [2.40, 48.83],
        [2.45, 48.86],
        [2.40, 48.89],
        [2.30, 48.89],
        [2.25, 48.86],
    ]
    a = requests.post(
        f"{BASE}/api/locations",
        json={
            "name": "TEST5_Alpha",
            "color": "#FF3B30",
            "geojson": feature(a_coords),
            "source": "custom",
        },
        timeout=15,
    )
    a.raise_for_status()
    a_id = a.json()["id"]

    # Boundary B — hexagon SHIFTED but overlapping A, centered at (48.86, 2.37)
    b_coords = [
        [2.32, 48.83],
        [2.42, 48.83],
        [2.47, 48.86],
        [2.42, 48.89],
        [2.32, 48.89],
        [2.27, 48.86],
    ]
    b = requests.post(
        f"{BASE}/api/locations",
        json={
            "name": "TEST5_Beta",
            "color": "#34C759",
            "geojson": feature(b_coords),
            "source": "custom",
            "landmarks": [
                {"id": "seed-lm-1", "name": "SeededLM", "lat": 48.862, "lng": 2.372}
            ],
        },
        timeout=15,
    )
    b.raise_for_status()
    b_id = b.json()["id"]

    out = {"alpha_id": a_id, "beta_id": b_id}
    print(json.dumps(out))
    return out


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "cleanup":
        cleanup()
        print("cleaned")
    else:
        seed()
