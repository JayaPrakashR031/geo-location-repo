export const BOUNDARY_COLORS = [
  "#FF3B30",
  "#FF9500",
  "#FFCC00",
  "#4CD964",
  "#5AC8FA",
  "#007AFF",
  "#5856D6",
  "#FF2D55",
  "#8E8E93",
  "#A2845E",
  "#34C759",
  "#AF52DE",
  "#00C7BE",
  "#FF6B6B",
  "#2C7A7B",
  "#B45309",
];

export function firstAvailableColor(usedColors) {
  const taken = new Set(usedColors);
  return BOUNDARY_COLORS.find((c) => !taken.has(c)) || null;
}
