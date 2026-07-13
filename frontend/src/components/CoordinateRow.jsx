import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function CoordinateRow({ id, index, lat, lng, onChange, onDelete }) {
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
      className={cn(
        "flex items-center gap-2 p-2 border border-border bg-background",
        "hover:bg-muted/50 transition-colors",
        isDragging && "sortable-drag",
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
      <div className="flex-1 grid grid-cols-2 gap-1">
        <Input
          type="number"
          step="0.000001"
          value={lat}
          onChange={(e) => onChange(index, parseFloat(e.target.value), lng)}
          className="h-8 font-mono-data text-xs px-2 border-border rounded-sm"
          data-testid={`coord-lat-input-${index}`}
        />
        <Input
          type="number"
          step="0.000001"
          value={lng}
          onChange={(e) => onChange(index, lat, parseFloat(e.target.value))}
          className="h-8 font-mono-data text-xs px-2 border-border rounded-sm"
          data-testid={`coord-lng-input-${index}`}
        />
      </div>
      <button
        type="button"
        aria-label="delete point"
        data-testid={`coord-delete-${index}`}
        onClick={() => onDelete(index)}
        className="text-muted-foreground hover:text-destructive transition-colors p-1"
      >
        <Trash2 size={14} />
      </button>
    </div>
  );
}
