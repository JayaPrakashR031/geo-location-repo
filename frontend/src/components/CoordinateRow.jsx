import { memo } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, MoreVertical, Pencil, Trash2, Check } from "lucide-react";
import { Input } from "@/components/ui/input";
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
  onChange,
  onDelete,
  onToggleEdit,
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
      className={cn(
        "flex items-center gap-2 p-2 border border-border bg-background",
        "hover:bg-muted/50 transition-colors",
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
      <span
        className="font-mono-data text-xs text-muted-foreground w-6 text-right shrink-0"
        data-testid={`coord-index-${index}`}
      >
        {String(index + 1).padStart(2, "0")}
      </span>

      {isEditing ? (
        <div className="flex-1 grid grid-cols-2 gap-1">
          <Input
            type="number"
            step="0.000001"
            value={Number.isFinite(lat) ? lat : ""}
            onChange={(e) => onChange(id, parseFloat(e.target.value), lng)}
            className="h-8 font-mono-data text-xs px-2 border-border rounded-sm"
            data-testid={`coord-lat-input-${index}`}
            aria-label={`Latitude for point ${index + 1}`}
          />
          <Input
            type="number"
            step="0.000001"
            value={Number.isFinite(lng) ? lng : ""}
            onChange={(e) => onChange(id, lat, parseFloat(e.target.value))}
            className="h-8 font-mono-data text-xs px-2 border-border rounded-sm"
            data-testid={`coord-lng-input-${index}`}
            aria-label={`Longitude for point ${index + 1}`}
          />
        </div>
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
