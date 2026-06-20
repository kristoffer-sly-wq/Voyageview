# Voyage View Fast Canvas V66 — ETA Duration Readability Fix

Changes from V65:
- Fixed the ETA remaining-time display so it no longer shows decimal days like `9.4 days to go`.
- ETA now displays human-readable duration, for example: `9 days 9 hrs to go`.
- Manual ETA and calculated ETA both use the same duration formatter.
- Handles sub-day ETAs with hours/minutes instead of decimal days.

Unchanged:
- RTZ import parser
- Coordinate parser
- Web Mercator projection
- Route order
- Route progress/rhumb calculations
- Marine Map tile stack
- Camera/flyover logic
- Video export logic
- Current position zoom range
- Solstad logo size

Validation:
- JavaScript syntax check passed.
