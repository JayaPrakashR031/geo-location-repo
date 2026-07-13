import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, Search, MapPin, Eye } from "lucide-react";
import { toast } from "sonner";
import { searchPlaces, normalizePolygon } from "@/lib/nominatim";
import { BoundaryMap, BoundaryOverlay } from "@/components/BoundaryMap";
import { ColorPicker } from "@/components/ColorPicker";
import { firstAvailableColor } from "@/lib/palette";
import { createLocation } from "@/lib/api";
import {
  polygonAreaSqm,
  formatArea,
  MIN_BOUNDARY_AREA_SQM,
} from "@/lib/geo";
import { geoJSONToLatLngs } from "@/lib/nominatim";

export function LocationSearchDialog({
  open,
  onOpenChange,
  usedColors,
  onSaved,
  existingLocations = [],
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(null);
  const [name, setName] = useState("");
  const [color, setColor] = useState(null);
  const [saving, setSaving] = useState(false);
  const [showExisting, setShowExisting] = useState(false);
  const navigate = useNavigate();

  const polygon = useMemo(
    () => (selected ? normalizePolygon(selected.geojson) : null),
    [selected],
  );

  const area = useMemo(
    () => (polygon ? polygonAreaSqm(polygon.latlngs) : 0),
    [polygon],
  );

  const tooSmall = polygon && area < MIN_BOUNDARY_AREA_SQM;

  const otherBoundaries = useMemo(
    () =>
      existingLocations
        .map((l) => ({
          id: l.id,
          name: l.name,
          color: l.color,
          latlngs: geoJSONToLatLngs(l.geojson),
        }))
        .filter((b) => b.latlngs.length >= 3),
    [existingLocations],
  );

  useEffect(() => {
    if (!open) {
      setQuery("");
      setResults([]);
      setSelected(null);
      setName("");
      setColor(null);
    }
  }, [open]);

  useEffect(() => {
    if (!query || query.length < 2) {
      setResults([]);
      return;
    }
    const handle = setTimeout(async () => {
      setLoading(true);
      try {
        const data = await searchPlaces(query);
        setResults(data);
      } catch (e) {
        toast.error("Search failed. Try again.");
      } finally {
        setLoading(false);
      }
    }, 400);
    return () => clearTimeout(handle);
  }, [query]);

  const handleSelectResult = (r) => {
    setSelected(r);
    setName(r.display_name.split(",")[0] || r.display_name);
    setColor(firstAvailableColor(usedColors));
  };

  const canSave =
    selected && polygon && polygon.latlngs.length >= 3 && name && color && !tooSmall;

  const handleSaveAsIs = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      const geojson = {
        type: "Feature",
        properties: {},
        geometry: polygon.geometry,
      };
      const created = await createLocation({
        name,
        color,
        geojson,
        source: "nominatim",
      });
      toast.success(`Saved "${created.name}"`);
      onSaved?.(created);
      onOpenChange(false);
    } catch (e) {
      const msg = e?.response?.data?.detail || "Failed to save";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleCustomize = () => {
    if (!selected || !polygon || polygon.latlngs.length < 3) return;
    navigate("/editor/new", {
      state: {
        prefillName: name,
        prefillColor: color,
        prefillLatLngs: polygon.latlngs,
      },
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-4xl p-0 bg-background border border-border rounded-sm"
        data-testid="search-dialog"
      >
        <DialogHeader className="p-6 border-b border-border">
          <DialogTitle className="font-display text-2xl">
            Add new location
          </DialogTitle>
          <DialogDescription className="text-muted-foreground">
            Search a place — we&apos;ll fetch its default boundary from OpenStreetMap.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 md:grid-cols-5 h-[520px]">
          {/* Left: search + results */}
          <div className="md:col-span-2 border-r border-border flex flex-col">
            <div className="p-4 border-b border-border">
              <div className="relative">
                <Search
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                  size={16}
                />
                <Input
                  autoFocus
                  placeholder="Search a city, country, region…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="pl-9 rounded-sm"
                  data-testid="search-input"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto">
              {loading && (
                <div className="flex items-center justify-center py-6 text-muted-foreground">
                  <Loader2 className="animate-spin mr-2" size={16} /> Searching…
                </div>
              )}
              {!loading && results.length === 0 && (
                <div className="p-6 text-sm text-muted-foreground">
                  Start typing to find a place.
                </div>
              )}
              <ul>
                {results.map((r) => {
                  const isSel = selected?.place_id === r.place_id;
                  const hasPoly =
                    r.geojson?.type === "Polygon" ||
                    r.geojson?.type === "MultiPolygon";
                  return (
                    <li key={r.place_id}>
                      <button
                        type="button"
                        data-testid={`search-result-${r.place_id}`}
                        onClick={() => hasPoly && handleSelectResult(r)}
                        disabled={!hasPoly}
                        className={`w-full text-left px-4 py-3 border-b border-border hover:bg-muted/50 transition-colors ${
                          isSel ? "bg-muted" : ""
                        } ${!hasPoly ? "opacity-40 cursor-not-allowed" : ""}`}
                      >
                        <div className="flex items-start gap-2">
                          <MapPin
                            size={14}
                            className="mt-0.5 text-muted-foreground shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-medium truncate">
                              {r.display_name.split(",")[0]}
                            </div>
                            <div className="text-xs text-muted-foreground truncate">
                              {r.display_name}
                            </div>
                            {!hasPoly && (
                              <div className="text-[10px] text-destructive mt-1">
                                No boundary available
                              </div>
                            )}
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          {/* Right: preview */}
          <div className="md:col-span-3 flex flex-col">
            <div className="flex-1 relative">
              {polygon ? (
                <BoundaryMap
                  key={selected?.place_id}
                  latlngs={polygon.latlngs}
                  color={color || "#007AFF"}
                  className="absolute inset-0"
                >
                  {showExisting &&
                    otherBoundaries.map((b) => (
                      <BoundaryOverlay
                        key={b.id}
                        latlngs={b.latlngs}
                        color={b.color}
                        opacity={0.15}
                      />
                    ))}
                </BoundaryMap>
              ) : (
                <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
                  Select a search result to preview its boundary.
                </div>
              )}
              {otherBoundaries.length > 0 && polygon && (
                <label
                  className="absolute top-3 right-3 z-[400] bg-background/95 border border-border rounded-sm px-2 py-1 flex items-center gap-2 cursor-pointer shadow-sm"
                  data-testid="preview-show-existing-toggle"
                >
                  <Checkbox
                    checked={showExisting}
                    onCheckedChange={setShowExisting}
                    aria-label="Show existing boundaries"
                    data-testid="preview-show-existing-checkbox"
                  />
                  <span className="text-[11px] inline-flex items-center gap-1">
                    <Eye size={11} /> Existing ({otherBoundaries.length})
                  </span>
                </label>
              )}
            </div>
            {selected && (
              <div
                className="border-t border-border p-4 space-y-4"
                data-testid="preview-actions"
              >
                <div className="grid grid-cols-1 gap-3">
                  <div>
                    <label className="text-xs uppercase tracking-wider text-muted-foreground">
                      Name
                    </label>
                    <Input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="mt-1 rounded-sm"
                      data-testid="preview-name-input"
                    />
                  </div>
                  <div>
                    <label className="text-xs uppercase tracking-wider text-muted-foreground">
                      Color
                    </label>
                    <div className="mt-2">
                      <ColorPicker
                        value={color}
                        onChange={setColor}
                        takenColors={usedColors}
                      />
                    </div>
                  </div>
                </div>
                <div
                  className="text-[11px] font-mono-data text-muted-foreground"
                  data-testid="preview-area-readout"
                >
                  area {formatArea(area)}
                  {tooSmall && (
                    <span
                      className="ml-2 px-1.5 py-0.5 border border-destructive text-destructive rounded-sm"
                      data-testid="preview-area-warn"
                    >
                      below {formatArea(MIN_BOUNDARY_AREA_SQM)} — can&apos;t be
                      a boundary. Save it as a landmark in the editor.
                    </span>
                  )}
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    className="flex-1 rounded-sm"
                    onClick={handleCustomize}
                    disabled={!selected || !polygon || polygon.latlngs.length < 3}
                    data-testid="customize-boundary-btn"
                  >
                    Customize boundary
                  </Button>
                  <Button
                    className="flex-1 rounded-sm"
                    onClick={handleSaveAsIs}
                    disabled={!canSave || saving}
                    data-testid="use-boundary-btn"
                  >
                    {saving ? "Saving…" : "Use this boundary"}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
