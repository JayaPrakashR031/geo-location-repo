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
import { ArrowLeft, Plus, Save, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { CoordinateRow } from "@/components/CoordinateRow";
import { BoundaryMap } from "@/components/BoundaryMap";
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
          // Prefilled points come as labels (saved boundary style)
          setEditingIds(new Set());
        } else {
          const doc = await getLocation(id);
          setName(doc.name);
          setColor(doc.color);
          const latlngs = geoJSONToLatLngs(doc.geojson);
          setPoints(
            latlngs.map((p) => ({ id: nextId(), lat: p[0], lng: p[1] })),
          );
          setEditingIds(new Set());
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

  const handleSave = async () => {
    if (!name.trim()) return toast.error("Please enter a name");
    if (!color) return toast.error("Please pick a color");
    if (points.length < 3) return toast.error("A boundary needs at least 3 points");

    const geojson = latlngsToGeoJSON(points.map((p) => [p.lat, p.lng]));
    const payload = {
      name: name.trim(),
      color,
      geojson,
      source: isNew ? "custom" : undefined,
    };
    setSaving(true);
    try {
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

  const sortableIds = useMemo(() => points.map((p) => p.id), [points]);
  const latlngs = useMemo(() => points.map((p) => [p.lat, p.lng]), [points]);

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
        />
      </div>
    </div>
  );
}
