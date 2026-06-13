# Voyage View Fast Canvas V27 — Video Render Safety Fix

Fixes from V26:
- Fixed issue where video rendering could stop/freeze near the final return/end section.
- Added safe fallback so a camera/view calculation cannot stop the video export.
- Timeline now automatically stays inside the 60-second recording window.
- Reduced overly long timing limits:
  - Close hold max 22s
  - Flyover max 32s
  - Return max 15s

Upload only:
- index.html
- README.md optional
