# Voyage View Fast Canvas V65 — Marine Export Detail + Anchored Zoom-Out

Changes from V63/V64:
- Uses the old/original-style real-time video export loop instead of the slow fixed-frame render path.
- Marine Map now renders in export using the same close-zoom tile level as live preview, so close renders no longer downgrade to Light Map only.
- OpenSeaMap seamark and actual depth-contour overlays are allowed during export where the tiles are available.
- Current position zoom range is now -2 to 8.
- Final zoom-out now first zooms out from the current vessel position, then pans to the full-route center.
- No RTZ import, coordinate parser, projection, route order, or route-progress math changes.

Notes:
- Marine map detail still depends on internet/tile availability and OpenSeaMap coverage.
- Depth contours are only from the actual map overlay; no fake/manual soundings are drawn.
