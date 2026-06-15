# Voyage View Fast Canvas V59 — Performance Regression Reset

This version fixes the slow/sloppy video export regression by reverting the performance-sensitive export path closer to the original fast renderer.

Changes from V58:
- Video export uses the original real-time `requestAnimationFrame` recording loop again.
- Removed the slower fixed/offline frame stepping loop used in V57/V58.
- Export now prefers the faster browser recorder path first instead of prioritizing potentially slow MP4/H.264/VP9 encoders.
- During recording, Marine Map renders with one reliable worldwide land/place-name base layer capped at z7, like the original renderer.
- Live Marine Map still keeps OpenSeaMap seamark/depth-contour overlays where available.
- RTZ import, coordinates, projection, route order, route progress, flyover/camera timing, and route geometry were not changed.

Notes:
- A guaranteed MP4 file from a browser-only HTML app depends on the browser's MediaRecorder support. Fast export is prioritized in this build because the previous MP4-first/fixed-frame approach caused the regression.
- For onboard TV display, export should now behave much closer to the original fast file.
