import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  MapPin,
  Trash2,
  Plus,
  Crosshair,
  MousePointerClick,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  BoundaryMap,
  BoundaryOverlay,
  LandmarkPin,
} from "@/components/BoundaryMap";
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
import { listLocations } from "@/lib/api";
import { pointInPolygon, latlngsToRing } from "@/lib/geo";
import { geoJSONToLatLngs } from "@/lib/nominatim";
import { useMap } from "react-leaflet";
import L from "leaflet";

// Fits the map to include all boundary latlngs, once, on first render.
function FitAllBounds({ boundaries }) {
  const map = useMap();
  const didFit = useRef(false);
  useEffect(() => {
    if (didFit.current) return;
    if (!boundaries || boundaries.length === 0) return;
    const all = boundaries.flatMap((b) => b.latlngs);
    if (all.length === 0) return;
    const bounds = L.latLngBounds(all);
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [40, 40] });
      didFit.current = true;
    }
  }, [boundaries, map]);
  return null;
}

// Purely frontend test panel: drop virtual "users" and see which boundary contains each.
export default function TestPanel() {
  const [locations, setLocations] = useState([]);
  const [users, setUsers] = useState([]); // [{id, name, lat, lng, boundaryId?}]
  const [placing, setPlacing] = useState(false); // click-to-place mode
  const [choice, setChoice] = useState(null); // {userId, options: [boundary]}
  const [pickedBoundaryId, setPickedBoundaryId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [mapInstance, setMapInstance] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const data = await listLocations();
        setLocations(data);
      } catch (e) {
        toast.error("Failed to load boundaries");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const boundaries = useMemo(
    () =>
      locations
        .map((l) => ({
          id: l.id,
          name: l.name,
          color: l.color,
          latlngs: geoJSONToLatLngs(l.geojson),
          landmarks: l.landmarks || [],
        }))
        .filter((b) => b.latlngs.length >= 3),
    [locations],
  );

  const findContainingBoundaries = useCallback(
    (lat, lng) => {
      const matches = [];
      for (const b of boundaries) {
        if (pointInPolygon([lng, lat], latlngsToRing(b.latlngs))) {
          matches.push(b);
        }
      }
      return matches;
    },
    [boundaries],
  );

  const evaluateUser = useCallback(
    (user) => {
      const matches = findContainingBoundaries(user.lat, user.lng);
      if (matches.length === 0) {
        toast.info(`${user.name} is outside all boundaries.`);
        setUsers((prev) =>
          prev.map((u) => (u.id === user.id ? { ...u, boundaryId: null } : u)),
        );
      } else if (matches.length === 1) {
        toast.success(`${user.name} is in ${matches[0].name}`);
        setUsers((prev) =>
          prev.map((u) =>
            u.id === user.id ? { ...u, boundaryId: matches[0].id } : u,
          ),
        );
      } else {
        setPickedBoundaryId(matches[0].id);
        setChoice({ userId: user.id, options: matches });
      }
    },
    [findContainingBoundaries],
  );

  const addUserAt = useCallback(
    (lat, lng) => {
      const id = `u-${Date.now()}`;
      const name = `Test user ${users.length + 1}`;
      const user = { id, name, lat, lng, boundaryId: null };
      setUsers((prev) => [...prev, user]);
      evaluateUser(user);
    },
    [users.length, evaluateUser],
  );

  const handleAddAtCenter = useCallback(() => {
    if (mapInstance) {
      const c = mapInstance.getCenter();
      addUserAt(c.lat, c.lng);
      return;
    }
    if (boundaries.length > 0 && boundaries[0].latlngs.length > 0) {
      const [lat, lng] = boundaries[0].latlngs[0];
      addUserAt(lat, lng);
    } else {
      addUserAt(0, 0);
    }
  }, [mapInstance, boundaries, addUserAt]);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      toast.error("Geolocation not supported by this browser");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        addUserAt(pos.coords.latitude, pos.coords.longitude);
        toast.success("Placed at your location");
      },
      (err) => {
        toast.error(
          err.code === err.PERMISSION_DENIED
            ? "Location permission denied — click the map to place manually"
            : "Could not get your location",
        );
        setPlacing(true);
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const handleMapClick = useCallback(
    (lat, lng) => {
      if (!placing) return;
      setPlacing(false);
      addUserAt(lat, lng);
    },
    [placing, addUserAt],
  );

  const handleUserDrag = useCallback(
    (userId, lat, lng) => {
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, lat, lng } : u)),
      );
      // Re-evaluate after drag
      const dragged = { ...users.find((u) => u.id === userId), lat, lng };
      if (dragged?.id) evaluateUser(dragged);
    },
    [users, evaluateUser],
  );

  const deleteUser = useCallback((userId) => {
    setUsers((prev) => prev.filter((u) => u.id !== userId));
  }, []);

  const renameUser = useCallback((userId, name) => {
    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, name } : u)),
    );
  }, []);

  const confirmChoice = () => {
    if (!choice || !pickedBoundaryId) return;
    const boundary = choice.options.find((b) => b.id === pickedBoundaryId);
    if (!boundary) return;
    setUsers((prev) =>
      prev.map((u) =>
        u.id === choice.userId ? { ...u, boundaryId: boundary.id } : u,
      ),
    );
    toast.success(
      `${users.find((u) => u.id === choice.userId)?.name || "User"} is in ${
        boundary.name
      }`,
    );
    setChoice(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-muted-foreground">
        Loading test panel…
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-background">
      <aside
        className="w-[380px] shrink-0 border-r border-border flex flex-col"
        data-testid="test-panel"
      >
        <div className="p-4 border-b border-border">
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-xs uppercase tracking-wider text-muted-foreground hover:text-foreground"
            data-testid="test-back-link"
          >
            <ArrowLeft size={14} /> All boundaries
          </Link>
          <h1
            className="font-display font-bold text-2xl mt-2"
            data-testid="test-title"
          >
            Test panel
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Drop virtual users on the map to check which boundary contains
            them. Nothing is saved.
          </p>
        </div>

        <div className="p-4 border-b border-border grid grid-cols-1 gap-2">
          <Button
            className="rounded-sm"
            onClick={handleUseMyLocation}
            data-testid="use-my-location-btn"
          >
            <Crosshair size={14} className="mr-1" /> Use my location
          </Button>
          <Button
            variant={placing ? "default" : "outline"}
            className="rounded-sm"
            onClick={() => setPlacing((p) => !p)}
            data-testid="toggle-place-mode-btn"
          >
            <MousePointerClick size={14} className="mr-1" />{" "}
            {placing ? "Click map to place… (cancel)" : "Add user via map click"}
          </Button>
          <Button
            variant="outline"
            className="rounded-sm"
            onClick={handleAddAtCenter}
            data-testid="add-user-center-btn"
          >
            <Plus size={14} className="mr-1" /> Add at map center
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          <label className="text-[10px] uppercase tracking-widest text-muted-foreground">
            Users ({users.length})
          </label>
          {users.length === 0 && (
            <div className="text-xs text-muted-foreground border border-dashed border-border p-4 rounded-sm">
              No users placed yet. Use one of the buttons above.
            </div>
          )}
          <div className="flex flex-col gap-2" data-testid="users-list">
            {users.map((u, i) => {
              const inBoundary = u.boundaryId
                ? boundaries.find((b) => b.id === u.boundaryId)
                : null;
              return (
                <div
                  key={u.id}
                  className="border border-border rounded-sm p-2 space-y-1"
                  data-testid={`test-user-row-${i}`}
                >
                  <div className="flex items-center gap-2">
                    <MapPin
                      size={12}
                      className="text-muted-foreground shrink-0"
                    />
                    <Input
                      value={u.name}
                      onChange={(e) => renameUser(u.id, e.target.value)}
                      className="h-7 text-xs rounded-sm flex-1"
                      data-testid={`test-user-name-${i}`}
                    />
                    <button
                      type="button"
                      onClick={() => deleteUser(u.id)}
                      className="text-muted-foreground hover:text-destructive p-1"
                      data-testid={`test-user-delete-${i}`}
                      aria-label={`Delete ${u.name}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                  <div className="font-mono-data text-[10px] text-muted-foreground pl-6">
                    {u.lat.toFixed(5)}, {u.lng.toFixed(5)}
                  </div>
                  <div
                    className="pl-6 text-xs"
                    data-testid={`test-user-status-${i}`}
                  >
                    {inBoundary ? (
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: inBoundary.color }}
                        />
                        in <strong>{inBoundary.name}</strong>
                      </span>
                    ) : (
                      <span className="text-muted-foreground">
                        outside all boundaries
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </aside>

      <div className="flex-1 relative">
        <BoundaryMap
          points={[]}
          color="#007AFF"
          onMapClick={handleMapClick}
          onMapReady={setMapInstance}
          initialCenter={boundaries[0]?.latlngs?.[0] || [20, 0]}
          initialZoom={boundaries.length > 0 ? 6 : 2}
          fitBounds={false}
          className="absolute inset-0"
        >
          {boundaries.map((b) => (
            <BoundaryOverlay
              key={b.id}
              latlngs={b.latlngs}
              color={b.color}
              opacity={0.2}
            />
          ))}
          <FitAllBounds boundaries={boundaries} />
          {boundaries.flatMap((b) =>
            (b.landmarks || []).map((lm) => (
              <LandmarkPin
                key={`${b.id}-${lm.id}`}
                id={lm.id}
                lat={lm.lat}
                lng={lm.lng}
                name={lm.name}
                color={b.color}
              />
            )),
          )}
          {users.map((u) => (
            <LandmarkPin
              key={u.id}
              id={u.id}
              lat={u.lat}
              lng={u.lng}
              name={u.name}
              color="#09090b"
              draggable
              onDrag={handleUserDrag}
            />
          ))}
        </BoundaryMap>
        {placing && (
          <div
            className="absolute top-4 left-1/2 -translate-x-1/2 z-[400] bg-foreground text-background px-3 py-1.5 rounded-sm text-xs font-mono-data shadow"
            data-testid="place-mode-banner"
          >
            Click anywhere on the map to place a test user
          </div>
        )}
      </div>

      {/* Overlap-choice dialog */}
      <AlertDialog
        open={!!choice}
        onOpenChange={(o) => !o && setChoice(null)}
      >
        <AlertDialogContent data-testid="overlap-choice-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>Multiple boundaries match</AlertDialogTitle>
            <AlertDialogDescription>
              This point falls inside {choice?.options?.length} overlapping
              boundaries. Pick which one this user represents.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1" data-testid="overlap-choice-list">
            {choice?.options?.map((b) => (
              <label
                key={b.id}
                className="flex items-center gap-2 p-2 border border-border rounded-sm cursor-pointer hover:bg-muted/50"
              >
                <input
                  type="radio"
                  name="overlap-target"
                  value={b.id}
                  checked={pickedBoundaryId === b.id}
                  onChange={() => setPickedBoundaryId(b.id)}
                  data-testid={`overlap-choice-${b.id}`}
                />
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: b.color }}
                />
                <span className="text-sm">{b.name}</span>
              </label>
            ))}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="overlap-cancel">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmChoice}
              data-testid="overlap-confirm"
            >
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
