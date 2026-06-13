# Voyage View Fast Canvas V33 — Restored Four Zoom Controls

Fixes:
- Restored from a working base after the V31 blank-map issue.
- Removed leftover broken JavaScript references to old hidden controls.
- Added the requested four zoom controls:
  - Overview zoom
  - Follow sailed route zoom
  - Current position zoom
  - Final route view zoom
- Kept only two timing controls:
  - Stationary time seconds
  - Total flyover time seconds

Zoom meaning:
- Negative = farther out
- 0 = Fit Route
- Positive = closer in

Suggested start:
- Overview zoom: -0.75
- Follow sailed route zoom: 1.25
- Current position zoom: 1.75
- Final route view zoom: -0.25
- Stationary time: 12
- Total flyover time: 36

Upload only:
- index.html
- README.md optional
