# Geo Boundary Studio — PRD

## Problem Statement (original)
Build an app to manage location boundaries. User searches a location via Nominatim, sees its default polygon on a map, chooses to save as-is or customize. Customize mode = split-pane editor with a Leaflet map + side panel containing name input, color picker (unique color per boundary), and a draggable/sortable list of lat/lng points. Markers are draggable on the map (updates panel); reordering in the panel reorders the polygon. Save persists a standard GeoJSON Polygon Feature. Colors must be unique across boundaries. User can view/edit/delete saved boundaries.

## User Choices
- Map: Leaflet + OpenStreetMap
- Search API: Nominatim (free, no key)
- Storage: Backend DB (MongoDB), storing full GeoJSON as-is
- Format: Standard GeoJSON Polygon Feature
- Color: any color, but must be unique per boundary

## Architecture
- FastAPI backend at /api with MongoDB (collection `locations`)
- React frontend (react-router) with react-leaflet, @dnd-kit for reordering, sonner toasts, shadcn/ui
- Endpoints: GET/POST /api/locations, GET/PUT/DELETE /api/locations/{id}
- Backend enforces color uniqueness (HTTP 409 on conflict)

## What's implemented (2026-02)
- Locations list dashboard with color chips, empty state, delete confirmation
- Add-location dialog: Nominatim search (debounced), polygon preview map, name + color picker, "Use this boundary" (save) and "Customize boundary" (navigate to editor)
- Editor (split pane): name input, ColorPicker with taken-colors disabled (X-icon), Points list with dnd-kit sortable rows and inline editable lat/lng (JetBrains Mono), Add point (adds at map center), delete point, draggable numbered markers on Leaflet map, polygon overlay in selected color
- Persistence: standard GeoJSON Polygon Feature in MongoDB
- Design: Swiss high-contrast (Cabinet Grotesk + IBM Plex Sans + JetBrains Mono for data), sharp 1px borders, no gradients

## Backlog (P1/P2)
- P1: Multi-select delete, duplicate boundary, import/export GeoJSON files
- P1: Toggle map-click-to-add-point mode
- P2: Ring hole support (interior polygons), multi-polygon boundaries
- P2: Turf.js area/perimeter stats in the panel
- P2: Share links / public read-only view
