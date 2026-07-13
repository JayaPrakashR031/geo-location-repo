import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Plus,
  MapPin,
  Trash2,
  Edit3,
  X,
  Download,
  Upload,
  Share2,
  Eye,
  FlaskConical,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import {
  listLocations,
  deleteLocation,
  createLocation,
} from "@/lib/api";
import { LocationSearchDialog } from "@/components/LocationSearchDialog";
import { firstAvailableColor } from "@/lib/palette";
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

export default function LocationsList() {
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null); // single delete
  const [bulkConfirm, setBulkConfirm] = useState(false); // bulk delete confirm
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const fileInputRef = useRef(null);
  const [importing, setImporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listLocations();
      setLocations(data);
      // prune stale selections
      setSelectedIds((prev) => {
        const ids = new Set(data.map((d) => d.id));
        const next = new Set();
        for (const s of prev) if (ids.has(s)) next.add(s);
        return next;
      });
    } catch (e) {
      toast.error("Failed to load locations");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleDelete = async () => {
    if (!pendingDelete) return;
    try {
      await deleteLocation(pendingDelete.id);
      toast.success(`Deleted "${pendingDelete.name}"`);
      setPendingDelete(null);
      load();
    } catch (e) {
      toast.error("Delete failed");
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    setBulkDeleting(true);
    try {
      const ids = Array.from(selectedIds);
      const byId = new Map(locations.map((l) => [l.id, l]));
      const results = await Promise.allSettled(
        ids.map((id) => deleteLocation(id)),
      );
      const failedNames = [];
      results.forEach((r, i) => {
        if (r.status === "rejected") {
          failedNames.push(byId.get(ids[i])?.name || ids[i]);
        }
      });
      const ok = results.length - failedNames.length;
      if (failedNames.length === 0) {
        toast.success(`Deleted ${ok} boundaries`);
      } else {
        const label = failedNames.slice(0, 3).join(", ");
        const more =
          failedNames.length > 3 ? ` +${failedNames.length - 3} more` : "";
        toast.error(
          `Deleted ${ok}. Failed on: ${label}${more}`,
          { duration: 6000 },
        );
      }
      setSelectedIds(new Set());
      setBulkConfirm(false);
      load();
    } finally {
      setBulkDeleting(false);
    }
  };

  // ---- Export ----
  const buildFeatureCollection = (list) => ({
    type: "FeatureCollection",
    features: list.map((loc) => {
      const feature = loc.geojson || {};
      return {
        type: "Feature",
        properties: {
          id: loc.id,
          name: loc.name,
          color: loc.color,
          source: loc.source,
          created_at: loc.created_at,
          updated_at: loc.updated_at,
          ...(feature.properties || {}),
        },
        geometry: feature.geometry || feature,
      };
    }),
  });

  const downloadJSON = (data, filename) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/geo+json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportAll = () => {
    if (locations.length === 0) return toast.error("Nothing to export");
    const list =
      selectedIds.size > 0
        ? locations.filter((l) => selectedIds.has(l.id))
        : locations;
    const fc = buildFeatureCollection(list);
    downloadJSON(
      fc,
      `boundaries-${new Date().toISOString().slice(0, 10)}.geojson`,
    );
    toast.success(`Exported ${list.length} boundaries`);
  };

  // ---- Import ----
  const handleImportClick = () => fileInputRef.current?.click();

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // reset for re-selecting same file
    if (!file) return;
    setImporting(true);
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      const features =
        data.type === "FeatureCollection"
          ? data.features || []
          : data.type === "Feature"
            ? [data]
            : data.type === "Polygon" || data.type === "MultiPolygon"
              ? [{ type: "Feature", properties: {}, geometry: data }]
              : [];
      if (features.length === 0) throw new Error("No features found");

      const usedColors = new Set(locations.map((l) => l.color));
      let ok = 0;
      const failed = [];
      for (let i = 0; i < features.length; i++) {
        const f = features[i];
        const name =
          f.properties?.name ||
          f.properties?.NAME ||
          `Imported ${new Date().toISOString().slice(0, 10)} #${i + 1}`;
        let color = f.properties?.color;
        if (!color || usedColors.has(color)) {
          color = firstAvailableColor(Array.from(usedColors));
        }
        if (!color) {
          failed.push(`${name} (no free color)`);
          continue;
        }
        // normalize geometry
        let geometry = f.geometry;
        if (geometry?.type === "MultiPolygon") {
          // pick largest ring
          let best = [];
          for (const poly of geometry.coordinates) {
            const ring = poly?.[0] || [];
            if (ring.length > best.length) best = ring;
          }
          geometry = { type: "Polygon", coordinates: [best] };
        }
        if (geometry?.type !== "Polygon") {
          failed.push(`${name} (unsupported geometry)`);
          continue;
        }
        try {
          await createLocation({
            name,
            color,
            source: "imported",
            geojson: {
              type: "Feature",
              properties: f.properties || {},
              geometry,
            },
          });
          usedColors.add(color);
          ok++;
        } catch (err) {
          failed.push(name);
        }
      }
      if (failed.length === 0) {
        toast.success(`Imported ${ok} boundaries`);
      } else {
        toast.error(
          `Imported ${ok}. Failed: ${failed.slice(0, 3).join(", ")}${
            failed.length > 3 ? ` +${failed.length - 3} more` : ""
          }`,
          { duration: 6000 },
        );
      }
      load();
    } catch (err) {
      toast.error(`Invalid file: ${err.message || "parse error"}`);
    } finally {
      setImporting(false);
    }
  };

  const toggleSelect = useCallback((id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const selectAll = useCallback(() => {
    setSelectedIds((prev) => {
      if (prev.size === locations.length) return new Set();
      return new Set(locations.map((l) => l.id));
    });
  }, [locations]);

  const clearSelection = useCallback(() => setSelectedIds(new Set()), []);

  const usedColors = useMemo(() => locations.map((l) => l.color), [locations]);
  const allSelected =
    locations.length > 0 && selectedIds.size === locations.length;
  const someSelected = selectedIds.size > 0 && !allSelected;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="max-w-7xl mx-auto px-6 py-6 flex items-center justify-between">
          <div>
            <h1
              className="font-display font-bold text-3xl"
              data-testid="app-title"
            >
              Geo Boundary Studio
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Search, draw, and manage location boundaries with precision.
            </p>
          </div>
          <div className="flex gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".geojson,.json,application/geo+json,application/json"
              className="hidden"
              onChange={handleImportFile}
              data-testid="import-file-input"
            />
            <Button
              variant="outline"
              className="rounded-sm"
              onClick={handleImportClick}
              disabled={importing}
              data-testid="import-btn"
            >
              <Upload size={16} className="mr-1" />{" "}
              {importing ? "Importing…" : "Import"}
            </Button>
            <Button
              variant="outline"
              className="rounded-sm"
              onClick={handleExportAll}
              disabled={locations.length === 0}
              data-testid="export-btn"
            >
              <Download size={16} className="mr-1" /> Export
              {selectedIds.size > 0 ? ` (${selectedIds.size})` : ""}
            </Button>
            <Button
              variant="outline"
              className="rounded-sm"
              asChild
              data-testid="test-panel-btn"
            >
              <Link to="/test">
                <FlaskConical size={16} className="mr-1" /> Test
              </Link>
            </Button>
            <Button
              variant="outline"
              className="rounded-sm"
              asChild
              data-testid="new-blank-btn"
            >
              <Link to="/editor/new">
                <Edit3 size={16} className="mr-1" /> Blank editor
              </Link>
            </Button>
            <Button
              className="rounded-sm"
              onClick={() => setDialogOpen(true)}
              data-testid="add-location-btn"
            >
              <Plus size={16} className="mr-1" /> Add new location
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        {loading ? (
          <div className="text-muted-foreground text-sm">Loading…</div>
        ) : locations.length === 0 ? (
          <EmptyState onAdd={() => setDialogOpen(true)} />
        ) : (
          <div>
            <div className="flex items-center justify-between mb-4 gap-4 flex-wrap">
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <Checkbox
                    checked={
                      allSelected
                        ? true
                        : someSelected
                          ? "indeterminate"
                          : false
                    }
                    onCheckedChange={selectAll}
                    data-testid="select-all-checkbox"
                    aria-label="Select all boundaries"
                  />
                  <span className="text-sm font-medium">
                    {allSelected ? "Unselect all" : "Select all"}
                  </span>
                </label>
                {selectedIds.size > 0 && (
                  <span
                    className="text-xs font-mono-data text-muted-foreground"
                    data-testid="selection-count"
                  >
                    {selectedIds.size} selected
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {selectedIds.size > 0 && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={clearSelection}
                      className="rounded-sm"
                      data-testid="clear-selection-btn"
                    >
                      <X size={14} className="mr-1" /> Clear
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => setBulkConfirm(true)}
                      className="rounded-sm"
                      data-testid="bulk-delete-btn"
                    >
                      <Trash2 size={14} className="mr-1" /> Delete selected (
                      {selectedIds.size})
                    </Button>
                  </>
                )}
                <span
                  className="font-mono-data text-xs text-muted-foreground"
                  data-testid="locations-count"
                >
                  {locations.length.toString().padStart(2, "0")} total
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {locations.map((loc) => (
                <LocationCard
                  key={loc.id}
                  loc={loc}
                  selected={selectedIds.has(loc.id)}
                  onToggleSelect={toggleSelect}
                  onDelete={setPendingDelete}
                />
              ))}
            </div>
          </div>
        )}
      </main>

      <LocationSearchDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        usedColors={usedColors}
        existingLocations={locations}
        onSaved={() => load()}
      />

      <AlertDialog
        open={!!pendingDelete}
        onOpenChange={(o) => !o && setPendingDelete(null)}
      >
        <AlertDialogContent data-testid="delete-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete boundary?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove &quot;{pendingDelete?.name}&quot;.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="delete-cancel">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              data-testid="delete-confirm"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={bulkConfirm} onOpenChange={setBulkConfirm}>
        <AlertDialogContent data-testid="bulk-delete-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {selectedIds.size} boundaries?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove the selected boundaries. This action
              cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="bulk-delete-cancel">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleBulkDelete}
              disabled={bulkDeleting}
              data-testid="bulk-delete-confirm"
            >
              {bulkDeleting ? "Deleting…" : "Delete all"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

const LocationCard = memo(function LocationCard({
  loc,
  selected,
  onToggleSelect,
  onDelete,
}) {
  const coords = loc.geojson?.geometry?.coordinates?.[0];
  const pointCount = coords?.length ? Math.max(0, coords.length - 1) : 0;

  const handleShare = async (l) => {
    const url = `${window.location.origin}/view/${l.id}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        toast.success("Share link copied", { description: url });
      } else {
        // Fallback
        window.prompt("Copy this link", url);
      }
    } catch (e) {
      window.prompt("Copy this link", url);
    }
  };

  return (
    <div
      className={`border rounded-sm bg-background hover:shadow-sm transition-shadow group relative ${
        selected ? "border-foreground" : "border-border"
      }`}
      data-testid={`location-card-${loc.id}`}
      data-selected={selected ? "true" : "false"}
    >
      <div
        className="h-3 w-full"
        style={{ backgroundColor: loc.color }}
        data-testid={`location-color-${loc.id}`}
      />
      <div className="absolute top-5 left-3 z-10">
        <Checkbox
          checked={selected}
          onCheckedChange={() => onToggleSelect(loc.id)}
          data-testid={`select-location-${loc.id}`}
          aria-label={`Select ${loc.name}`}
          className="bg-background"
        />
      </div>
      <div className="p-4 pl-10 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1 text-xs text-muted-foreground mb-1">
              <MapPin size={12} />
              <span className="uppercase tracking-wider font-mono-data">
                {loc.source || "custom"}
              </span>
            </div>
            <h3
              className="font-display font-semibold text-lg truncate"
              data-testid={`location-name-${loc.id}`}
            >
              {loc.name}
            </h3>
          </div>
        </div>
        <div className="font-mono-data text-xs text-muted-foreground">
          {pointCount} points
        </div>
        <div className="flex gap-2 pt-2 border-t border-border">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="flex-1 rounded-sm"
            data-testid={`edit-location-${loc.id}`}
          >
            <Link to={`/editor/${loc.id}`}>
              <Edit3 size={14} className="mr-1" /> Edit
            </Link>
          </Button>
          <Button
            asChild
            variant="outline"
            size="sm"
            className="rounded-sm"
            data-testid={`view-location-${loc.id}`}
            title="Open read-only view"
          >
            <Link to={`/view/${loc.id}`}>
              <Eye size={14} />
            </Link>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleShare(loc)}
            className="rounded-sm"
            title="Copy share link"
            data-testid={`share-location-${loc.id}`}
          >
            <Share2 size={14} />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onDelete(loc)}
            className="rounded-sm text-destructive hover:text-destructive"
            data-testid={`delete-location-${loc.id}`}
          >
            <Trash2 size={14} />
          </Button>
        </div>
      </div>
    </div>
  );
});

function EmptyState({ onAdd }) {
  return (
    <div
      className="border border-dashed border-border rounded-sm p-16 text-center"
      data-testid="empty-state"
    >
      <div className="inline-flex items-center justify-center w-12 h-12 border border-border rounded-full mb-4">
        <MapPin size={20} />
      </div>
      <h3 className="font-display font-semibold text-xl mb-2">
        No boundaries yet
      </h3>
      <p className="text-sm text-muted-foreground mb-6 max-w-md mx-auto">
        Start by searching a place — we&apos;ll pull its default boundary from
        OpenStreetMap. You can save it as-is or customize point by point.
      </p>
      <Button onClick={onAdd} className="rounded-sm" data-testid="empty-add-btn">
        <Plus size={16} className="mr-1" /> Add new location
      </Button>
    </div>
  );
}
