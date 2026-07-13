"""Iteration 5 backend regression suite: verifies landmarks flow on
POST / GET / PUT /api/locations plus a smoke check of legacy CRUD.
Uses pytest and the public REACT_APP_BACKEND_URL.
"""
import os
import uuid
import requests
import pytest

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://custom-geo-mapper.preview.emergentagent.com").rstrip("/")


def _hex_ring(cx=2.35, cy=48.85, dx=0.02, dy=0.02):
    return [
        [cx - dx, cy - dy],
        [cx + dx, cy - dy],
        [cx + dx + 0.005, cy],
        [cx + dx, cy + dy],
        [cx - dx, cy + dy],
        [cx - dx - 0.005, cy],
        [cx - dx, cy - dy],
    ]


def _feature(coords):
    return {
        "type": "Feature",
        "properties": {},
        "geometry": {"type": "Polygon", "coordinates": [coords]},
    }


@pytest.fixture(scope="module")
def api():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    yield s
    # module-level teardown
    r = s.get(f"{BASE_URL}/api/locations")
    if r.ok:
        for loc in r.json():
            if str(loc.get("name", "")).startswith("TEST5_"):
                s.delete(f"{BASE_URL}/api/locations/{loc['id']}")


# ---- Health / basic ----
class TestHealth:
    def test_root(self, api):
        r = api.get(f"{BASE_URL}/api/")
        assert r.status_code == 200
        assert r.json().get("message")

    def test_list_locations_shape(self, api):
        r = api.get(f"{BASE_URL}/api/locations")
        assert r.status_code == 200
        assert isinstance(r.json(), list)


# ---- Landmarks: POST / GET / PUT ----
class TestLandmarks:
    def test_create_with_landmarks_returns_them(self, api):
        color = f"#{uuid.uuid4().hex[:6].upper()}"
        payload = {
            "name": "TEST5_LM_Create",
            "color": color,
            "geojson": _feature(_hex_ring(cx=2.35, cy=48.85)),
            "source": "custom",
            "landmarks": [
                {"id": "lm-a", "name": "Cafe", "lat": 48.85, "lng": 2.35},
                {"id": "lm-b", "name": "Park", "lat": 48.855, "lng": 2.352},
            ],
        }
        r = api.post(f"{BASE_URL}/api/locations", json=payload)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["name"] == "TEST5_LM_Create"
        assert "landmarks" in data
        assert len(data["landmarks"]) == 2
        assert {lm["name"] for lm in data["landmarks"]} == {"Cafe", "Park"}
        # numeric assertion
        for lm in data["landmarks"]:
            assert isinstance(lm["lat"], float)
            assert isinstance(lm["lng"], float)

        # GET must persist landmarks
        loc_id = data["id"]
        g = api.get(f"{BASE_URL}/api/locations/{loc_id}")
        assert g.status_code == 200
        got = g.json()
        assert len(got["landmarks"]) == 2
        names = sorted(lm["name"] for lm in got["landmarks"])
        assert names == ["Cafe", "Park"]

    def test_create_without_landmarks_defaults_empty(self, api):
        color = f"#{uuid.uuid4().hex[:6].upper()}"
        payload = {
            "name": "TEST5_LM_NoLand",
            "color": color,
            "geojson": _feature(_hex_ring(cx=2.40, cy=48.85)),
            "source": "custom",
        }
        r = api.post(f"{BASE_URL}/api/locations", json=payload)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data.get("landmarks") == []

    def test_put_preserves_landmarks(self, api):
        color = f"#{uuid.uuid4().hex[:6].upper()}"
        payload = {
            "name": "TEST5_LM_Update",
            "color": color,
            "geojson": _feature(_hex_ring(cx=2.30, cy=48.85)),
            "source": "custom",
            "landmarks": [
                {"id": "lm-1", "name": "Alpha", "lat": 48.85, "lng": 2.30},
            ],
        }
        r = api.post(f"{BASE_URL}/api/locations", json=payload)
        assert r.status_code == 200
        loc_id = r.json()["id"]

        # PUT with an appended landmark
        put_payload = {
            **payload,
            "landmarks": [
                {"id": "lm-1", "name": "Alpha", "lat": 48.85, "lng": 2.30},
                {"id": "lm-2", "name": "Beta", "lat": 48.86, "lng": 2.31},
            ],
        }
        u = api.put(f"{BASE_URL}/api/locations/{loc_id}", json=put_payload)
        assert u.status_code == 200
        assert len(u.json()["landmarks"]) == 2

        g = api.get(f"{BASE_URL}/api/locations/{loc_id}")
        assert g.status_code == 200
        got = g.json()
        assert len(got["landmarks"]) == 2
        beta = [lm for lm in got["landmarks"] if lm["name"] == "Beta"][0]
        assert beta["lat"] == 48.86
        assert beta["lng"] == 2.31

    def test_put_can_clear_landmarks(self, api):
        color = f"#{uuid.uuid4().hex[:6].upper()}"
        payload = {
            "name": "TEST5_LM_Clear",
            "color": color,
            "geojson": _feature(_hex_ring(cx=2.32, cy=48.87)),
            "source": "custom",
            "landmarks": [{"id": "lm-x", "name": "X", "lat": 48.87, "lng": 2.32}],
        }
        r = api.post(f"{BASE_URL}/api/locations", json=payload)
        loc_id = r.json()["id"]

        u = api.put(
            f"{BASE_URL}/api/locations/{loc_id}",
            json={**payload, "landmarks": []},
        )
        assert u.status_code == 200
        assert u.json()["landmarks"] == []

        g = api.get(f"{BASE_URL}/api/locations/{loc_id}")
        assert g.json()["landmarks"] == []


# ---- Regression: unchanged behavior ----
class TestNoRegressions:
    def test_duplicate_color_conflict(self, api):
        color = f"#{uuid.uuid4().hex[:6].upper()}"
        base = {
            "name": "TEST5_dup_a",
            "color": color,
            "geojson": _feature(_hex_ring(cx=2.20, cy=48.85)),
            "source": "custom",
        }
        r1 = api.post(f"{BASE_URL}/api/locations", json=base)
        assert r1.status_code == 200
        r2 = api.post(
            f"{BASE_URL}/api/locations",
            json={**base, "name": "TEST5_dup_b"},
        )
        assert r2.status_code == 409

    def test_get_nonexistent_returns_404(self, api):
        r = api.get(f"{BASE_URL}/api/locations/does-not-exist-12345")
        assert r.status_code == 404

    def test_delete_nonexistent_returns_404(self, api):
        r = api.delete(f"{BASE_URL}/api/locations/does-not-exist-99")
        assert r.status_code == 404

    def test_delete_removes(self, api):
        color = f"#{uuid.uuid4().hex[:6].upper()}"
        r = api.post(
            f"{BASE_URL}/api/locations",
            json={
                "name": "TEST5_delete_me",
                "color": color,
                "geojson": _feature(_hex_ring(cx=2.10, cy=48.75)),
                "source": "custom",
            },
        )
        loc_id = r.json()["id"]
        d = api.delete(f"{BASE_URL}/api/locations/{loc_id}")
        assert d.status_code == 200
        g = api.get(f"{BASE_URL}/api/locations/{loc_id}")
        assert g.status_code == 404
