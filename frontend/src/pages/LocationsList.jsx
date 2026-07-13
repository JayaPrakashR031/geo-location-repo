import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, MapPin, Trash2, Edit3 } from "lucide-react";
import { Button } from "@/components/ui/button";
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
  const [pendingDelete, setPendingDelete] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const data = await listLocations();
      setLocations(data);
    } catch (e) {
      toast.error("Failed to load locations");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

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

  const usedColors = locations.map((l) => l.color);

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border">
        <div className="max-w-7xl mx-auto px-6 py-6 flex items-center justify-between">
          <div>
            <h1 className="font-display font-bold text-3xl" data-testid="app-title">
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

      {/* Main */}
      <main className="max-w-7xl mx-auto px-6 py-8">
        {loading ? (
          <div className="text-muted-foreground text-sm">Loading…</div>
        ) : locations.length === 0 ? (
          <EmptyState onAdd={() => setDialogOpen(true)} />
        ) : (
          <div>
            <div className="flex items-baseline justify-between mb-4">
              <h2 className="font-display font-semibold text-lg">
                Saved boundaries
              </h2>
              <span
                className="font-mono-data text-xs text-muted-foreground"
                data-testid="locations-count"
              >
                {locations.length.toString().padStart(2, "0")} total
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {locations.map((loc) => (
                <LocationCard
                  key={loc.id}
                  loc={loc}
                  onDelete={() => setPendingDelete(loc)}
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
            <AlertDialogAction onClick={handleDelete} data-testid="delete-confirm">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function LocationCard({ loc, onDelete }) {
  const pointCount =
    loc.geojson?.geometry?.coordinates?.[0]?.length > 0
      ? Math.max(0, loc.geojson.geometry.coordinates[0].length - 1)
      : 0;

  return (
    <div
      className="border border-border rounded-sm bg-background hover:shadow-sm transition-shadow group"
      data-testid={`location-card-${loc.id}`}
    >
      <div
        className="h-3 w-full"
        style={{ backgroundColor: loc.color }}
        data-testid={`location-color-${loc.id}`}
      />
      <div className="p-4 space-y-3">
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
            onClick={onDelete}
            className="rounded-sm text-destructive hover:text-destructive"
            data-testid={`delete-location-${loc.id}`}
          >
            <Trash2 size={14} />
          </Button>
        </div>
      </div>
    </div>
  );
}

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
