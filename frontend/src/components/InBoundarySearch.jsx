import { useEffect, useMemo, useState } from "react";
import { Search, Loader2, MapPin, ChevronDown } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { searchPlaces } from "@/lib/nominatim";
import { pointInPolygon, latlngsToRing, ringBBox } from "@/lib/geo";

// Search box that filters Nominatim results to those inside the current polygon.
// Selecting a result pans the map. If the desired place is not in the list,
// an "Other — enter manually" option lets the user type free text (unbounded)
// or paste explicit lat/lng and pan the map.
export function InBoundarySearch({ latlngs, map }) {
  const [query, setQuery] = useState("");
  const [rawResults, setRawResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [manualLat, setManualLat] = useState("");
  const [manualLng, setManualLng] = useState("");
  const [manualQuery, setManualQuery] = useState("");

  const ring = useMemo(() => latlngsToRing(latlngs), [latlngs]);
  const bbox = useMemo(() => (ring.length >= 3 ? ringBBox(ring) : null), [ring]);

  // Filter results to only those inside the polygon
  const filtered = useMemo(() => {
    if (!rawResults?.length || ring.length < 3) return [];
    return rawResults.filter((r) => {
      const lat = parseFloat(r.lat);
      const lng = parseFloat(r.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
      return pointInPolygon([lng, lat], ring);
    });
  }, [rawResults, ring]);

  useEffect(() => {
    if (!query || query.length < 2 || !bbox) {
      setRawResults([]);
      return;
    }
    const handle = setTimeout(async () => {
      setLoading(true);
      try {
        // Nominatim: use viewbox + bounded to keep results near polygon bbox
        const [minLng, minLat, maxLng, maxLat] = bbox;
        const url = new URL("https://nominatim.openstreetmap.org/search");
        url.searchParams.set("q", query);
        url.searchParams.set("format", "json");
        url.searchParams.set("limit", "15");
        url.searchParams.set(
          "viewbox",
          `${minLng},${maxLat},${maxLng},${minLat}`,
        );
        url.searchParams.set("bounded", "1");
        const res = await fetch(url.toString(), {
          headers: { "Accept-Language": "en" },
        });
        const data = await res.json();
        setRawResults(Array.isArray(data) ? data : []);
      } catch (e) {
        toast.error("Search failed");
      } finally {
        setLoading(false);
      }
    }, 400);
    return () => clearTimeout(handle);
  }, [query, bbox]);

  const panTo = (lat, lng, zoom = 15) => {
    if (map) {
      map.setView([lat, lng], zoom, { animate: true });
    }
  };

  const handleSelect = (r) => {
    panTo(parseFloat(r.lat), parseFloat(r.lon));
    setQuery("");
    setRawResults([]);
  };

  const handleManualSearch = async () => {
    if (!manualQuery.trim()) return;
    setLoading(true);
    try {
      const data = await searchPlaces(manualQuery, { limit: 1 });
      if (data && data.length > 0) {
        const r = data[0];
        panTo(parseFloat(r.lat), parseFloat(r.lon));
        toast.success(`Panned to "${r.display_name.split(",")[0]}"`);
      } else {
        toast.info("No global match — pan the map manually.");
      }
    } catch (e) {
      toast.error("Search failed");
    } finally {
      setLoading(false);
    }
  };

  const handleManualCoords = () => {
    const lat = parseFloat(manualLat);
    const lng = parseFloat(manualLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      toast.error("Enter valid lat / lng");
      return;
    }
    panTo(lat, lng, 16);
  };

  const disabled = !bbox;
  const showOther = !loading && query.length >= 2 && filtered.length === 0;

  return (
    <div className="space-y-2" data-testid="in-boundary-search">
      <label className="text-[10px] uppercase tracking-widest text-muted-foreground">
        Search inside boundary
      </label>
      <div className="relative">
        <Search
          className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          size={14}
        />
        <Input
          disabled={disabled}
          placeholder={
            disabled ? "Add ≥3 points first" : "Find a place inside the region…"
          }
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="pl-8 h-8 text-xs rounded-sm"
          data-testid="in-boundary-search-input"
        />
        {loading && (
          <Loader2
            size={12}
            className="absolute right-2 top-1/2 -translate-y-1/2 animate-spin text-muted-foreground"
          />
        )}
      </div>

      {filtered.length > 0 && (
        <ul
          className="max-h-56 overflow-y-auto border border-border rounded-sm divide-y divide-border"
          data-testid="in-boundary-results"
        >
          {filtered.map((r) => (
            <li key={r.place_id}>
              <button
                type="button"
                data-testid={`in-boundary-result-${r.place_id}`}
                onClick={() => handleSelect(r)}
                className="w-full text-left px-2 py-1.5 hover:bg-muted/70 transition-colors flex items-start gap-2"
              >
                <MapPin
                  size={12}
                  className="mt-0.5 text-muted-foreground shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate">
                    {r.display_name.split(",")[0]}
                  </div>
                  <div className="text-[10px] text-muted-foreground truncate">
                    {r.display_name}
                  </div>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      {showOther && (
        <div
          className="border border-dashed border-border rounded-sm p-2 space-y-2"
          data-testid="in-boundary-other"
        >
          <div className="text-[11px] text-muted-foreground">
            Not in the list? Use <strong>Other</strong> to search anywhere or
            enter coordinates.
          </div>
          <button
            type="button"
            onClick={() => setShowManual((s) => !s)}
            className="text-xs font-medium hover:text-foreground text-muted-foreground flex items-center gap-1"
            data-testid="in-boundary-other-toggle"
          >
            <ChevronDown
              size={12}
              className={`transition-transform ${showManual ? "rotate-180" : ""}`}
            />
            Other — enter manually
          </button>
          {showManual && (
            <div className="space-y-2 pt-1">
              <div className="flex gap-1">
                <Input
                  placeholder="Search anywhere (unbounded)"
                  value={manualQuery}
                  onChange={(e) => setManualQuery(e.target.value)}
                  className="h-7 text-xs rounded-sm"
                  data-testid="manual-search-input"
                />
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 rounded-sm text-xs"
                  onClick={handleManualSearch}
                  data-testid="manual-search-btn"
                >
                  Go
                </Button>
              </div>
              <div className="grid grid-cols-[1fr_1fr_auto] gap-1">
                <Input
                  placeholder="lat"
                  value={manualLat}
                  onChange={(e) => setManualLat(e.target.value)}
                  className="h-7 text-xs font-mono-data rounded-sm"
                  data-testid="manual-lat-input"
                />
                <Input
                  placeholder="lng"
                  value={manualLng}
                  onChange={(e) => setManualLng(e.target.value)}
                  className="h-7 text-xs font-mono-data rounded-sm"
                  data-testid="manual-lng-input"
                />
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 rounded-sm text-xs"
                  onClick={handleManualCoords}
                  data-testid="manual-coords-btn"
                >
                  Pan
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
