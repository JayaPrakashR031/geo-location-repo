import { useEffect, useMemo, useState, useRef } from "react";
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
import { ArrowLeft, Plus, Save } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { CoordinateRow } from "@/components/CoordinateRow";
import { BoundaryMap } from "@/components/BoundaryMap";
import { ColorPicker } from "@/components/ColorPicker";
import { firstAvailableColor } from "@/lib/palette";
import {
  createLocation,
  updateLocation,
  getLocation,
  listLocations,
} from "@/lib/api";
import { latlngsToGeoJSON, geoJSONToLatLngs } from "@/lib/nominatim";

export default function LocationEditor() {
  const { id } = useParams();
  const isNew = !id || id === "new";
  const { state } = useLocation();
  const navigate = useNavigate();
  const mapRef = useRef(null);

  const [name, setName] = useState("");
  const [color, setColor] = useState(null);
  const [points, setPoints] = useState([]); // [{id, lat, lng}]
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
          // Use prefill from search dialog (if any)
          const prefillLatLngs = state?.prefillLatLngs || [];
          const usedColors = all.map((l) => l.color);
          setName(state?.prefillName || "");
          setColor(state?.prefillColor || firstAvailableColor(usedColors));
          setPoints(
            prefillLatLngs.map((p, i) => ({
              id: `p-${Date.now()}-${i}`,
              lat: p[0],
              lng: p[1],
            })),
          );
          setLoading(false);
        } else {
          const doc = await getLocation(id);
          setName(doc.name);
          setColor(doc.color);
          const latlngs = geoJSONToLatLngs(doc.geojson);
          setPoints(
            latlngs.map((p, i) => ({
              id: `p-${Date.now()}-${i}`,
              lat: p[0],
              lng: p[1],
            })),
          );
          setLoading(false);
        }
      } catch (e) {
        toast.error("Failed to load editor");
        setLoading(false);
      }
    })();
  }, [id]);

  const latlngs = useMemo(() => points.map((p) => [p.lat, p.lng]), [points]);

  const usedColorsExcludingSelf = useMemo(
    () =>
      allLocations
        .filter((l) => (isNew ? true : l.id !== id))
        .map((l) => l.color),
    [allLocations, id, isNew],
  );

  const updatePoint = (index, lat, lng) => {
    setPoints((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], lat, lng };
      return next;
    });
  };

  const deletePoint = (index) => {
    setPoints((prev) => prev.filter((_, i) => i !== index));
  };

  const addPoint = () => {
    let lat = 20;
    let lng = 0;
    const m = mapRef.current;
    if (m) {
      const c = m.getCenter();
      lat = c.lat;
      lng = c.lng;
    } else if (points.length > 0) {
      const last = points[points.length - 1];
      lat = last.lat + 0.001;
      lng = last.lng + 0.001;
    }
    setPoints((prev) => [
      ...prev,
      { id: `p-${Date.now()}-${prev.length}`, lat, lng },
    ]);
  };

  const handleDragEnd = (event) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setPoints((prev) => {
      const oldIndex = prev.findIndex((p) => p.id === active.id);
      const newIndex = prev.findIndex((p) => p.id === over.id);
      return arrayMove(prev, oldIndex, newIndex);
    });
  };

  const handleSave = async () => {
    if (!name.trim()) {
      toast.error("Please enter a name");
      return;
    }
    if (!color) {
      toast.error("Please pick a color");
      return;
    }
    if (points.length < 3) {
      toast.error("A boundary needs at least 3 points");
      return;
    }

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
      const msg = e?.response?.data?.detail || "Save failed";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-muted-foreground">
        Loading editor…
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-background">
      {/* Side Panel */}
      <aside
        className="w-[400px] shrink-0 border-r border-border flex flex-col"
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
                items={points.map((p) => p.id)}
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
                      onChange={updatePoint}
                      onDelete={deletePoint}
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

      {/* Map */}
      <div className="flex-1 relative">
        <BoundaryMap
          latlngs={latlngs}
          color={color || "#007AFF"}
          draggableMarkers
          onMarkerDrag={updatePoint}
          onMapReady={(m) => (mapRef.current = m)}
          initialCenter={latlngs[0] || [20, 0]}
          initialZoom={latlngs.length > 0 ? 10 : 2}
          className="absolute inset-0"
        />
      </div>
    </div>
  );
}
