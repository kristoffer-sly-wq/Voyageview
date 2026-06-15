# Voyage View Fast Canvas V62 — Current Position Zoom Range Fix

Changes from V61:
- Current position zoom can now go into negative values like the other zoom controls.
- Updated the Current position zoom input range from 0…5 to -2…5.
- Updated the Apply Settings clamp so negative current-position zoom values are saved and used.
- Updated saved-data version compatibility so V60+ saved projects remain accepted.

Unchanged:
- RTZ import
- Coordinate parsing
- Map projection
- Route order
- Route/rhumb/progress calculations
- Marine Map tile stack
- Camera/flyover/export logic
- Solstad logo sizing from V61

Validation:
- JS syntax check passed.

Upload:
- index.html
- README.md optional
