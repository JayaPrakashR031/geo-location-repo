import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, MapPin, Trash2, Edit3, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { listLocations, deleteLocation } from "@/lib/api";
import { LocationSearchDialog } from "@/components/LocationSearchDialog";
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
      const results = await Promise.allSettled(
        ids.map((id) => deleteLocation(id)),
      );
      const ok = results.filter((r) => r.status === "fulfilled").length;
      const fail = results.length - ok;
      if (fail === 0) toast.success(`Deleted ${ok} boundaries`);
      else toast.error(`Deleted ${ok}, failed ${fail}`);
      setSelectedIds(new Set());
      setBulkConfirm(false);
      load();
    } finally {
      setBulkDeleting(false);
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
