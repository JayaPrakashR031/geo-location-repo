import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams, Link } from "react-router-dom";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { ArrowLeft, Plus, Save, Trash2, X, MapPin, Eye } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { CoordinateRow } from "@/components/CoordinateRow";
import {
  BoundaryMap,
  BoundaryOverlay,
  LandmarkPin,
} from "@/components/BoundaryMap";
import { ColorPicker } from "@/components/ColorPicker";
import { InBoundarySearch } from "@/components/InBoundarySearch";
import { firstAvailableColor } from "@/lib/palette";
import {
  createLocation,
  updateLocation,
  getLocation,
  listLocations,
} from "@/lib/api";
import { latlngsToGeoJSON, geoJSONToLatLngs } from "@/lib/nominatim";
import {
  polygonAreaSqm,
  formatArea,
  MIN_BOUNDARY_AREA_SQM,
  pointInPolygon,
  latlngsToRing,
} from "@/lib/geo";

let uidCounter = 0;
const nextId = () => `p-${Date.now()}-${++uidCounter}`;

export default function LocationEditor() {
  const { id } = useParams();
  const isNew = !id || id === "new";
  const { state } = useLocation();
  const navigate = useNavigate();
  const mapRef = useRef(null);
  const [mapInstance, setMapInstance] = useState(null);

  const [name, setName] = useState("");
  const [color, setColor] = useState(null);
  const [points, setPoints] = useState([]); // [{id, lat, lng}]
  const [editingIds, setEditingIds] = useState(() => new Set()); // ids currently in edit mode
  const [selectedIds, setSelectedIds] = useState(() => new Set()); // ids selected for bulk delete
  const [landmarks, setLandmarks] = useState([]); // [{id, name, lat, lng}]
  const [showExisting, setShowExisting] = useState(false);
  const [areaWarn, setAreaWarn] = useState(null); // { area, overlaps: [locId,...] }
  const [landmarkAsName, setLandmarkAsName] = useState("");
  const [landmarkAsTarget, setLandmarkAsTarget] = useState(null); // location id
  const [convertingToLandmark, setConvertingToLandmark] = useState(false);
  const [allLocations, setAllLocations] = useState([]);
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  );

  useEffect(() => {
    (async () => {
      try {
        const all = await listLocations();
        setAllLocations(all);

        if (isNew) {
          const prefillLatLngs = state?.prefillLatLngs || [];
          const usedColors = all.map((l) => l.color);
          setName(state?.prefillName || "");
          setColor(state?.prefillColor || firstAvailableColor(usedColors));
          const initialPts = prefillLatLngs.map((p) => ({
            id: nextId(),
            lat: p[0],
            lng: p[1],
          }));
          setPoints(initialPts);
          setEditingIds(new Set());
          setLandmarks([]);
        } else {
          const doc = await getLocation(id);
          setName(doc.name);
          setColor(doc.color);
          const latlngs = geoJSONToLatLngs(doc.geojson);
          setPoints(
            latlngs.map((p) => ({ id: nextId(), lat: p[0], lng: p[1] })),
          );
          setEditingIds(new Set());
          setLandmarks(
            (doc.landmarks || []).map((lm) => ({
              id: lm.id || nextId(),
              name: lm.name,
              lat: lm.lat,
              lng: lm.lng,
            })),
          );
        }
      } catch (e) {
        toast.error("Failed to load editor");
      } finally {
        setLoading(false);
      }
    })();
  }, [id, isNew, state]);

  const usedColorsExcludingSelf = useMemo(
    () =>
      allLocations
        .filter((l) => (isNew ? true : l.id !== id))
        .map((l) => l.color),
    [allLocations, id, isNew],
  );

  // Stable callbacks — critical for memoized rows
  const updatePointById = useCallback((pid, lat, lng) => {
    setPoints((prev) => {
      const idx = prev.findIndex((p) => p.id === pid);
      if (idx < 0) return prev;
      if (prev[idx].lat === lat && prev[idx].lng === lng) return prev;
      const next = prev.slice();
      next[idx] = { ...next[idx], lat, lng };
      return next;
    });
  }, []);

  const deletePointById = useCallback((pid) => {
    setPoints((prev) => prev.filter((p) => p.id !== pid));
    setEditingIds((prev) => {
      if (!prev.has(pid)) return prev;
      const next = new Set(prev);
      next.delete(pid);
      return next;
    });
    setSelectedIds((prev) => {
      if (!prev.has(pid)) return prev;
      const next = new Set(prev);
      next.delete(pid);
      return next;
    });
  }, []);

  const toggleSelectById = useCallback((pid) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(pid)) next.delete(pid);
      else next.add(pid);
      return next;
    });
  }, []);

  const selectAllPoints = useCallback(() => {
    setSelectedIds((prev) => {
      if (prev.size === points.length) return new Set();
      return new Set(points.map((p) => p.id));
    });
  }, [points]);

  const clearSelection = useCallback(() => setSelectedIds(new Set()), []);

  const deleteSelected = useCallback(() => {
    if (selectedIds.size === 0) return;
    setPoints((prev) => prev.filter((p) => !selectedIds.has(p.id)));
    setEditingIds((prev) => {
      const next = new Set(prev);
      for (const s of selectedIds) next.delete(s);
      return next;
    });
    toast.success(
      `Removed ${selectedIds.size} point${selectedIds.size === 1 ? "" : "s"}`,
    );
    setSelectedIds(new Set());
  }, [selectedIds]);

  const toggleEditById = useCallback((pid) => {
    setEditingIds((prev) => {
      const next = new Set(prev);
      if (next.has(pid)) next.delete(pid);
      else next.add(pid);
      return next;
    });
  }, []);

  const addPoint = useCallback(() => {
    let lat = 20;
    let lng = 0;
    const m = mapRef.current;
    if (m) {
      const c = m.getCenter();
      lat = c.lat;
      lng = c.lng;
    }
    const newId = nextId();
    setPoints((prev) => [...prev, { id: newId, lat, lng }]);
    // New points start in edit mode; user toggles Done in kebab to make it a label
    setEditingIds((prev) => {
      const next = new Set(prev);
      next.add(newId);
      return next;
    });
  }, []);

  const handleDragEnd = useCallback((event) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setPoints((prev) => {
      const oldIndex = prev.findIndex((p) => p.id === active.id);
      const newIndex = prev.findIndex((p) => p.id === over.id);
      if (oldIndex < 0 || newIndex < 0) return prev;
      return arrayMove(prev, oldIndex, newIndex);
    });
  }, []);

  // ---- Landmarks ----
  const addLandmark = useCallback(() => {
    let lat = 20;
    let lng = 0;
    const m = mapRef.current;
    if (m) {
      const c = m.getCenter();
      lat = c.lat;
      lng = c.lng;
    }
    setLandmarks((prev) => [
      ...prev,
      { id: `lm-${Date.now()}-${prev.length}`, name: `Landmark ${prev.length + 1}`, lat, lng },
    ]);
  }, []);

  const updateLandmarkName = useCallback((lid, name) => {
    setLandmarks((prev) =>
      prev.map((l) => (l.id === lid ? { ...l, name } : l)),
    );
  }, []);

  const updateLandmarkLatLng = useCallback((lid, lat, lng) => {
    setLandmarks((prev) =>
      prev.map((l) => (l.id === lid ? { ...l, lat, lng } : l)),
    );
  }, []);

  const deleteLandmark = useCallback((lid) => {
    setLandmarks((prev) => prev.filter((l) => l.id !== lid));
  }, []);

  // Boundaries other than the one currently being edited
  const otherBoundaries = useMemo(
    () =>
      allLocations
        .filter((l) => (isNew ? true : l.id !== id))
        .map((l) => ({
          id: l.id,
          name: l.name,
          color: l.color,
          latlngs: geoJSONToLatLngs(l.geojson),
        }))
        .filter((b) => b.latlngs.length >= 3),
    [allLocations, id, isNew],
  );

  // Compute area for the current polygon (sqm)
  const latlngs = useMemo(() => points.map((p) => [p.lat, p.lng]), [points]);
  const currentArea = useMemo(() => polygonAreaSqm(latlngs), [latlngs]);

  // Boundaries overlapping the current polygon centroid (rough check via any point-in-polygon match)
  const overlappingOtherBoundaries = useMemo(() => {
    if (latlngs.length < 3) return [];
    // Sample the centroid of current polygon
    const cx =
      latlngs.reduce((s, [, lng]) => s + lng, 0) / latlngs.length;
    const cy =
      latlngs.reduce((s, [lat]) => s + lat, 0) / latlngs.length;
    return otherBoundaries.filter((b) =>
      pointInPolygon([cx, cy], latlngsToRing(b.latlngs)),
    );
  }, [latlngs, otherBoundaries]);

  const persistPayload = () => ({
    name: name.trim(),
    color,
    geojson: latlngsToGeoJSON(points.map((p) => [p.lat, p.lng])),
    source: isNew ? "custom" : undefined,
    landmarks: landmarks.map((l) => ({
      id: l.id,
      name: l.name,
      lat: l.lat,
      lng: l.lng,
    })),
  });

  const handleSave = async () => {
    if (!name.trim()) return toast.error("Please enter a name");
    if (!color) return toast.error("Please pick a color");
    if (points.length < 3) return toast.error("A boundary needs at least 3 points");

    // Area threshold — must be at least MIN_BOUNDARY_AREA_SQM to save as boundary.
    if (currentArea < MIN_BOUNDARY_AREA_SQM) {
      setLandmarkAsName(name.trim() || "New landmark");
      setLandmarkAsTarget(overlappingOtherBoundaries[0]?.id || null);
      setAreaWarn({
        area: currentArea,
        overlaps: overlappingOtherBoundaries.map((b) => b.id),
      });
      return;
    }

    setSaving(true);
    try {
      const payload = persistPayload();
      if (isNew) {
        await createLocation(payload);
        toast.success("Boundary saved");
      } else {
        await updateLocation(id, payload);
        toast.success("Boundary updated");
      }
      navigate("/");
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const convertToLandmark = async () => {
    if (!landmarkAsTarget) {
      toast.error("Pick an existing boundary to attach this landmark to");
      return;
    }
    const parent = allLocations.find((l) => l.id === landmarkAsTarget);
    if (!parent) return;
    setConvertingToLandmark(true);
    try {
      const cx =
        latlngs.reduce((s, [, lng]) => s + lng, 0) / latlngs.length;
      const cy =
        latlngs.reduce((s, [lat]) => s + lat, 0) / latlngs.length;
      const newLandmark = {
        id: `lm-${Date.now()}`,
        name: landmarkAsName.trim() || name.trim() || "Landmark",
        lat: cy,
        lng: cx,
      };
      const nextLandmarks = [...(parent.landmarks || []), newLandmark];
      await updateLocation(parent.id, {
        name: parent.name,
        color: parent.color,
        geojson: parent.geojson,
        source: parent.source,
        landmarks: nextLandmarks,
      });
      toast.success(
        `Added landmark "${newLandmark.name}" to ${parent.name}`,
      );
      setAreaWarn(null);
      navigate("/");
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Failed to add landmark");
    } finally {
      setConvertingToLandmark(false);
    }
  };

  const sortableIds = useMemo(() => points.map((p) => p.id), [points]);

  const handleMapReady = useCallback((m) => {
    mapRef.current = m;
    setMapInstance(m);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-muted-foreground">
        Loading editor…
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-background">
      <aside
        className="w-[420px] shrink-0 border-r border-border flex flex-col"
        data-testid="editor-panel"
      >
        <div className="p-4 border-b border-border">
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-xs uppercase tracking-wider text-muted-foreground hover:text-foreground"
            data-testid="back-link"
          >
            <ArrowLeft size={14} /> All boundaries
          </Link>
          <h1
            className="font-display font-bold text-2xl mt-2"
            data-testid="editor-title"
          >
            {isNew ? "New boundary" : "Edit boundary"}
          </h1>
          <div className="mt-2 flex items-center gap-2 text-[11px] text-muted-foreground font-mono-data">
            <span data-testid="area-readout">
              area {formatArea(currentArea)}
            </span>
            {currentArea > 0 && currentArea < MIN_BOUNDARY_AREA_SQM && (
              <span
                className="px-1.5 py-0.5 border border-destructive text-destructive rounded-sm"
                data-testid="area-warn-badge"
              >
                below min
              </span>
            )}
          </div>
          {otherBoundaries.length > 0 && (
            <label
              className="mt-3 flex items-center gap-2 cursor-pointer"
              data-testid="show-existing-toggle"
            >
              <Checkbox
                checked={showExisting}
                onCheckedChange={setShowExisting}
                aria-label="Show existing boundaries"
                data-testid="show-existing-checkbox"
              />
              <span className="text-xs text-muted-foreground inline-flex items-center gap-1">
                <Eye size={12} /> Show existing boundaries (
                {otherBoundaries.length})
              </span>
            </label>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          <section>
            <label className="text-[10px] uppercase tracking-widest text-muted-foreground">
              Location name
            </label>
            <Input
              className="mt-1 rounded-sm"
              placeholder="e.g. Downtown District"
              value={name}
              onChange={(e) => setName(e.target.value)}
              data-testid="name-input"
            />
          </section>

          <section>
            <label className="text-[10px] uppercase tracking-widest text-muted-foreground">
              Color
            </label>
            <div className="mt-2">
              <ColorPicker
                value={color}
                onChange={setColor}
                takenColors={usedColorsExcludingSelf}
              />
            </div>
          </section>

          <Separator />

          <InBoundarySearch latlngs={latlngs} map={mapInstance} />

          <Separator />

          <section>
            <div className="flex items-center justify-between mb-2">
              <label className="text-[10px] uppercase tracking-widest text-muted-foreground">
                Points ({points.length})
              </label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={addPoint}
                className="rounded-sm h-7 text-xs"
                data-testid="add-point-btn"
              >
                <Plus size={14} className="mr-1" /> Add point
              </Button>
            </div>

            {points.length > 0 && (
              <div
                className="flex items-center justify-between mb-2 gap-2 flex-wrap"
                data-testid="points-selection-bar"
              >
                <label className="flex items-center gap-2 cursor-pointer">
                  <Checkbox
                    checked={
                      selectedIds.size === 0
                        ? false
                        : selectedIds.size === points.length
                          ? true
                          : "indeterminate"
                    }
                    onCheckedChange={selectAllPoints}
                    data-testid="points-select-all"
                    aria-label="Select all points"
                  />
                  <span className="text-xs text-muted-foreground">
                    {selectedIds.size === points.length && points.length > 0
                      ? "Unselect all"
                      : "Select all"}
                  </span>
                </label>
                {selectedIds.size > 0 && (
                  <div className="flex items-center gap-1">
                    <span
                      className="text-[11px] font-mono-data text-muted-foreground"
                      data-testid="points-selection-count"
                    >
                      {selectedIds.size} selected
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={clearSelection}
                      className="rounded-sm h-7 text-xs"
                      data-testid="points-clear-selection"
                    >
                      <X size={12} className="mr-1" /> Clear
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={deleteSelected}
                      className="rounded-sm h-7 text-xs"
                      data-testid="points-bulk-delete"
                    >
                      <Trash2 size={12} className="mr-1" /> Delete
                    </Button>
                  </div>
                )}
              </div>
            )}

            {points.length === 0 && (
              <div className="text-xs text-muted-foreground border border-dashed border-border p-4 rounded-sm">
                No points yet. Click &quot;Add point&quot; to place your first marker on the map.
              </div>
            )}

            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={sortableIds}
                strategy={verticalListSortingStrategy}
              >
                <div className="flex flex-col gap-1" data-testid="points-list">
                  {points.map((p, i) => (
                    <CoordinateRow
                      key={p.id}
                      id={p.id}
                      index={i}
                      lat={p.lat}
                      lng={p.lng}
                      isEditing={editingIds.has(p.id)}
                      selected={selectedIds.has(p.id)}
                      onChange={updatePointById}
                      onDelete={deletePointById}
                      onToggleEdit={toggleEditById}
                      onToggleSelect={toggleSelectById}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          </section>

          <Separator />

          <section data-testid="landmarks-section">
            <div className="flex items-center justify-between mb-2">
              <label className="text-[10px] uppercase tracking-widest text-muted-foreground inline-flex items-center gap-1">
                <MapPin size={11} /> Landmarks ({landmarks.length})
              </label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={addLandmark}
                className="rounded-sm h-7 text-xs"
                data-testid="add-landmark-btn"
              >
                <Plus size={14} className="mr-1" /> Add landmark
              </Button>
            </div>

            {landmarks.length === 0 ? (
              <div className="text-xs text-muted-foreground border border-dashed border-border p-4 rounded-sm">
                No landmarks yet. Landmarks are places-of-interest specific to
                this boundary (parks, offices, entrances…). They&apos;re not
                shared with overlapping boundaries.
              </div>
            ) : (
              <div className="flex flex-col gap-1" data-testid="landmarks-list">
                {landmarks.map((lm, i) => (
                  <div
                    key={lm.id}
                    className="flex items-center gap-2 p-2 border border-border bg-background"
                    data-testid={`landmark-row-${i}`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: color || "#111" }}
                    />
                    <Input
                      value={lm.name}
                      onChange={(e) => updateLandmarkName(lm.id, e.target.value)}
                      className="h-7 text-xs px-2 rounded-sm flex-1"
                      data-testid={`landmark-name-${i}`}
                    />
                    <span
                      className="font-mono-data text-[10px] text-muted-foreground shrink-0"
                      data-testid={`landmark-coords-${i}`}
                      title={`${lm.lat}, ${lm.lng}`}
                    >
                      {lm.lat.toFixed(4)}, {lm.lng.toFixed(4)}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteLandmark(lm.id)}
                      className="text-muted-foreground hover:text-destructive p-1"
                      data-testid={`landmark-delete-${i}`}
                      aria-label={`Delete ${lm.name}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="p-4 border-t border-border">
          <Button
            className="w-full rounded-sm"
            onClick={handleSave}
            disabled={saving}
            data-testid="save-boundary-btn"
          >
            <Save size={16} className="mr-1" />{" "}
            {saving ? "Saving…" : isNew ? "Save boundary" : "Update boundary"}
          </Button>
        </div>
      </aside>

      <div className="flex-1 relative">
        <BoundaryMap
          points={points}
          color={color || "#007AFF"}
          draggableMarkers
          onMarkerDrag={updatePointById}
          onMapReady={handleMapReady}
          initialCenter={points[0] ? [points[0].lat, points[0].lng] : [20, 0]}
          initialZoom={points.length > 0 ? 10 : 2}
          className="absolute inset-0"
        >
          {showExisting &&
            otherBoundaries.map((b) => (
              <BoundaryOverlay
                key={b.id}
                latlngs={b.latlngs}
                color={b.color}
                opacity={0.1}
              />
            ))}
          {landmarks.map((lm) => (
            <LandmarkPin
              key={lm.id}
              id={lm.id}
              lat={lm.lat}
              lng={lm.lng}
              name={lm.name}
              color={color || "#111"}
              draggable
              onDrag={updateLandmarkLatLng}
            />
          ))}
        </BoundaryMap>
      </div>

      <AlertDialog
        open={!!areaWarn}
        onOpenChange={(o) => !o && setAreaWarn(null)}
      >
        <AlertDialogContent data-testid="area-warn-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>Boundary too small</AlertDialogTitle>
            <AlertDialogDescription>
              This shape covers only <strong>{formatArea(currentArea)}</strong>{" "}
              — smaller than the {formatArea(MIN_BOUNDARY_AREA_SQM)} minimum for
              a boundary. Save it as a landmark of an existing boundary
              instead.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-3">
            <div>
              <label className="text-[10px] uppercase tracking-widest text-muted-foreground">
                Landmark name
              </label>
              <Input
                value={landmarkAsName}
                onChange={(e) => setLandmarkAsName(e.target.value)}
                className="mt-1 rounded-sm"
                data-testid="landmark-as-name"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase tracking-widest text-muted-foreground">
                Attach to boundary
              </label>
              {overlappingOtherBoundaries.length === 0 ? (
                <div
                  className="mt-2 text-xs text-muted-foreground border border-dashed border-border p-3 rounded-sm"
                  data-testid="landmark-no-overlap"
                >
                  No existing boundary overlaps this location. Draw a larger
                  boundary here first, then add this as a landmark inside it.
                </div>
              ) : (
                <div className="mt-2 space-y-1" data-testid="landmark-target-list">
                  {overlappingOtherBoundaries.map((b) => (
                    <label
                      key={b.id}
                      className="flex items-center gap-2 p-2 border border-border rounded-sm cursor-pointer hover:bg-muted/50"
                    >
                      <input
                        type="radio"
                        name="landmark-target"
                        value={b.id}
                        checked={landmarkAsTarget === b.id}
                        onChange={() => setLandmarkAsTarget(b.id)}
                        data-testid={`landmark-target-${b.id}`}
                      />
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: b.color }}
                      />
                      <span className="text-sm">{b.name}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel data-testid="area-warn-cancel">
              Keep editing
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={convertToLandmark}
              disabled={
                overlappingOtherBoundaries.length === 0 ||
                !landmarkAsTarget ||
                convertingToLandmark
              }
              data-testid="area-warn-convert"
            >
              {convertingToLandmark ? "Saving…" : "Save as landmark"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
