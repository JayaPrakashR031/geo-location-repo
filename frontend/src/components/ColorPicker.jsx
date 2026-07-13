import { X, Check } from "lucide-react";
import { BOUNDARY_COLORS } from "@/lib/palette";
import { cn } from "@/lib/utils";

export function ColorPicker({ value, onChange, takenColors = [] }) {
  const taken = new Set(takenColors.filter((c) => c !== value));
  return (
    <div className="grid grid-cols-8 gap-2" data-testid="color-picker">
      {BOUNDARY_COLORS.map((color) => {
        const isTaken = taken.has(color);
        const isSelected = value === color;
        return (
          <button
            key={color}
            type="button"
            disabled={isTaken}
            data-testid={`color-swatch-${color.replace("#", "").toLowerCase()}`}
            data-color={color}
            data-taken={isTaken ? "true" : "false"}
            data-selected={isSelected ? "true" : "false"}
            onClick={() => !isTaken && onChange(color)}
            className={cn(
              "relative w-8 h-8 rounded-full transition-transform duration-150",
              "ring-offset-2 ring-offset-background",
              isSelected && "ring-2 ring-foreground scale-110",
              isTaken
                ? "opacity-30 cursor-not-allowed"
                : "hover:scale-110 cursor-pointer",
            )}
            style={{ backgroundColor: color }}
            title={isTaken ? `${color} — already used` : color}
          >
            {isTaken && (
              <X
                className="absolute inset-0 m-auto text-black"
                strokeWidth={3}
                size={16}
              />
            )}
            {isSelected && !isTaken && (
              <Check
                className="absolute inset-0 m-auto text-white"
                strokeWidth={3}
                size={14}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
