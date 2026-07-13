import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Edit3, Share2, Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { BoundaryMap } from "@/components/BoundaryMap";
import { getLocation } from "@/lib/api";
import { geoJSONToLatLngs } from "@/lib/nominatim";

export default function LocationView() {
  const { id } = useParams();
  const [loc, setLoc] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const doc = await getLocation(id);
        setLoc(doc);
      } catch (e) {
        setError(e?.response?.data?.detail || "Boundary not found");
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  const latlngs = useMemo(
    () => (loc ? geoJSONToLatLngs(loc.geojson) : []),
    [loc],
  );
  const points = useMemo(
    () => latlngs.map((p, i) => ({ id: `v-${i}`, lat: p[0], lng: p[1] })),
    [latlngs],
  );

  const handleShare = async () => {
    const url = `${window.location.origin}/view/${id}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        toast.success("Share link copied", { description: url });
      } else {
        window.prompt("Copy this link", url);
      }
    } catch {
      window.prompt("Copy this link", url);
    }
  };

  const handleExport = () => {
    if (!loc) return;
    const feature = {
      type: "Feature",
      properties: {
        id: loc.id,
        name: loc.name,
        color: loc.color,
        source: loc.source,
      },
      geometry: loc.geojson?.geometry || loc.geojson,
    };
    const fc = { type: "FeatureCollection", features: [feature] };
    const blob = new Blob([JSON.stringify(fc, null, 2)], {
      type: "application/geo+json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${loc.name.replace(/\s+/g, "_")}.geojson`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-muted-foreground">
        Loading…
      </div>
    );
  }
  if (error || !loc) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 text-muted-foreground">
        <div className="font-display text-2xl text-foreground">
          {error || "Boundary not found"}
        </div>
        <Button asChild variant="outline" className="rounded-sm">
          <Link to="/">
            <ArrowLeft size={14} className="mr-1" /> Back to home
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-background">
      <aside
        className="w-[380px] shrink-0 border-r border-border flex flex-col"
        data-testid="view-panel"
      >
        <div className="p-4 border-b border-border">
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-xs uppercase tracking-wider text-muted-foreground hover:text-foreground"
            data-testid="view-back-link"
          >
            <ArrowLeft size={14} /> All boundaries
          </Link>
          <div className="flex items-center gap-2 mt-3">
            <span
              className="w-4 h-4 rounded-full border border-border shrink-0"
              style={{ backgroundColor: loc.color }}
              data-testid="view-color-chip"
            />
            <h1
              className="font-display font-bold text-2xl truncate"
              data-testid="view-title"
            >
              {loc.name}
            </h1>
          </div>
          <div className="mt-2 text-[10px] uppercase tracking-widest text-muted-foreground font-mono-data">
            {loc.source || "custom"} • {points.length} points
          </div>
        </div>

        <div className="p-4 flex flex-col gap-2 border-b border-border">
          <Button
            asChild
            className="w-full rounded-sm"
            data-testid="view-edit-btn"
          >
            <Link to={`/editor/${loc.id}`}>
              <Edit3 size={14} className="mr-1" /> Edit boundary
            </Link>
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              className="rounded-sm"
              onClick={handleShare}
              data-testid="view-share-btn"
            >
              <Share2 size={14} className="mr-1" /> Share
            </Button>
            <Button
              variant="outline"
              className="rounded-sm"
              onClick={handleExport}
              data-testid="view-export-btn"
            >
              <Download size={14} className="mr-1" /> Export
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          <label className="text-[10px] uppercase tracking-widest text-muted-foreground">
            Coordinates
          </label>
          <Separator />
          <div className="flex flex-col gap-1" data-testid="view-points-list">
            {points.map((p, i) => (
              <div
                key={p.id}
                className="flex items-center gap-2 p-2 border border-border bg-background"
                data-testid={`view-point-${i}`}
              >
                <span className="font-mono-data text-xs text-muted-foreground w-6 text-right shrink-0">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="font-mono-data text-xs flex-1 truncate">
                  {p.lat.toFixed(6)}
                </span>
                <span className="font-mono-data text-xs flex-1 truncate">
                  {p.lng.toFixed(6)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </aside>

      <div className="flex-1 relative">
        <BoundaryMap
          points={points}
          color={loc.color}
          draggableMarkers={false}
          initialCenter={points[0] ? [points[0].lat, points[0].lng] : [20, 0]}
          initialZoom={10}
          className="absolute inset-0"
        />
      </div>
    </div>
  );
}
