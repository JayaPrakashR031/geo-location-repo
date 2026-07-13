import { memo, useEffect, useRef, useState } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, MoreVertical, Pencil, Trash2, Check } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

function formatNum(n) {
  if (typeof n !== "number" || Number.isNaN(n)) return "—";
  return n.toFixed(6);
}

function CoordinateRowInner({
  id,
  index,
  lat,
  lng,
  isEditing,
  selected,
  onChange,
  onDelete,
  onToggleEdit,
  onToggleSelect,
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-testid={`coordinate-row-${index}`}
      data-editing={isEditing ? "true" : "false"}
      data-selected={selected ? "true" : "false"}
      className={cn(
        "flex items-center gap-2 p-2 border bg-background",
        "hover:bg-muted/50 transition-colors",
        selected ? "border-foreground bg-muted/40" : "border-border",
        isDragging && "sortable-drag",
        isEditing && "ring-1 ring-foreground",
      )}
    >
      <button
        type="button"
        aria-label="drag"
        data-testid={`coord-drag-handle-${index}`}
        className="text-muted-foreground cursor-grab active:cursor-grabbing p-1"
        {...attributes}
        {...listeners}
      >
        <GripVertical size={16} />
      </button>
      <Checkbox
        checked={!!selected}
        onCheckedChange={() => onToggleSelect?.(id)}
        data-testid={`coord-select-${index}`}
        aria-label={`Select point ${index + 1}`}
        className="shrink-0"
      />
      <span
        className="font-mono-data text-xs text-muted-foreground w-6 text-right shrink-0"
        data-testid={`coord-index-${index}`}
      >
        {String(index + 1).padStart(2, "0")}
      </span>

      {isEditing ? (
        <CoordinateInputs
          id={id}
          index={index}
          lat={lat}
          lng={lng}
          onChange={onChange}
        />
      ) : (
        <button
          type="button"
          onClick={() => onToggleEdit(id)}
          className="flex-1 grid grid-cols-2 gap-1 text-left"
          data-testid={`coord-label-${index}`}
          aria-label={`Edit point ${index + 1}`}
        >
          <span
            className="h-8 flex items-center px-2 font-mono-data text-xs text-foreground border border-transparent hover:border-border rounded-sm truncate"
            data-testid={`coord-lat-label-${index}`}
            title={`lat: ${lat}`}
          >
            {formatNum(lat)}
          </span>
          <span
            className="h-8 flex items-center px-2 font-mono-data text-xs text-foreground border border-transparent hover:border-border rounded-sm truncate"
            data-testid={`coord-lng-label-${index}`}
            title={`lng: ${lng}`}
          >
            {formatNum(lng)}
          </span>
        </button>
      )}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="row options"
            data-testid={`coord-menu-${index}`}
            className="text-muted-foreground hover:text-foreground p-1 transition-colors"
          >
            <MoreVertical size={14} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="rounded-sm">
          <DropdownMenuItem
            onClick={() => onToggleEdit(id)}
            data-testid={`coord-menu-edit-${index}`}
          >
            {isEditing ? (
              <>
                <Check size={14} className="mr-2" /> Done
              </>
            ) : (
              <>
                <Pencil size={14} className="mr-2" /> Edit
              </>
            )}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => onDelete(id)}
            className="text-destructive focus:text-destructive"
            data-testid={`coord-menu-delete-${index}`}
          >
            <Trash2 size={14} className="mr-2" /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export const CoordinateRow = memo(CoordinateRowInner);

// Local-string inputs prevent transient NaN mid-typing (e.g., "-", "", "1.").
// External updates (e.g., marker drag) sync back into the field only when it's
// not focused.
function CoordinateInputs({ id, index, lat, lng, onChange }) {
  const latRef = useRef(null);
  const lngRef = useRef(null);
  const [latStr, setLatStr] = useState(() =>
    Number.isFinite(lat) ? String(lat) : "",
  );
  const [lngStr, setLngStr] = useState(() =>
    Number.isFinite(lng) ? String(lng) : "",
  );

  useEffect(() => {
    if (document.activeElement !== latRef.current) {
      setLatStr(Number.isFinite(lat) ? String(lat) : "");
    }
  }, [lat]);
  useEffect(() => {
    if (document.activeElement !== lngRef.current) {
      setLngStr(Number.isFinite(lng) ? String(lng) : "");
    }
  }, [lng]);

  const handleLat = (v) => {
    setLatStr(v);
    const n = parseFloat(v);
    if (Number.isFinite(n)) onChange(id, n, lng);
  };
  const handleLng = (v) => {
    setLngStr(v);
    const n = parseFloat(v);
    if (Number.isFinite(n)) onChange(id, lat, n);
  };
  const handleBlur = (which) => {
    // On blur, if the field is empty/invalid, snap back to the current numeric value
    if (which === "lat") {
      const n = parseFloat(latStr);
      if (!Number.isFinite(n))
        setLatStr(Number.isFinite(lat) ? String(lat) : "0");
    } else {
      const n = parseFloat(lngStr);
      if (!Number.isFinite(n))
        setLngStr(Number.isFinite(lng) ? String(lng) : "0");
    }
  };

  return (
    <div className="flex-1 grid grid-cols-2 gap-1">
      <Input
        ref={latRef}
        type="text"
        inputMode="decimal"
        value={latStr}
        onChange={(e) => handleLat(e.target.value)}
        onBlur={() => handleBlur("lat")}
        className="h-8 font-mono-data text-xs px-2 border-border rounded-sm"
        data-testid={`coord-lat-input-${index}`}
        aria-label={`Latitude for point ${index + 1}`}
      />
      <Input
        ref={lngRef}
        type="text"
        inputMode="decimal"
        value={lngStr}
        onChange={(e) => handleLng(e.target.value)}
        onBlur={() => handleBlur("lng")}
        className="h-8 font-mono-data text-xs px-2 border-border rounded-sm"
        data-testid={`coord-lng-input-${index}`}
        aria-label={`Longitude for point ${index + 1}`}
      />
    </div>
  );
}
