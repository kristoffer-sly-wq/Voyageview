# Voyage View Fast Canvas V68 — Marine Map Export Preload

Changes from V67:
- Fixes Marine Map not fully rendering during video export.
- Before recording starts, the app now preloads the visible Marine Map tiles at key camera positions.
- Export no longer starts immediately while close-zoom map tiles are still blank/loading.
- OpenSeaMap seamark and depth-contour layers are kept in the export path.
- Old failed tile marks are cleared before export so Marine Map tiles get a fresh load attempt.
- Keeps the original-style real-time video recorder, instead of the slow fixed-frame renderer.

Unchanged:
- RTZ import
- Coordinate parser
- Map projection
- Route order
- Route progress/rhumb calculations
- Camera/flyover timing
- ETA/time-to-go calculation from V67

Notes:
- The Marine Map still depends on live internet tile services. If the vessel internet blocks or delays some tiles, the app will wait briefly and then continue rather than freezing forever.
- Export may take a few seconds longer to start because it prepares the map first, but the recorded video should contain far more complete map detail.

Upload only:
- index.html
- README.md optional
