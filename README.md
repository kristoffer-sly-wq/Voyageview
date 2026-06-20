# Voyage View Fast Canvas V67 — Correct Time-To-Go

Fixes from V66:
- The ETA card no longer uses stale calendar distance when showing **time to go**.
- The **time to go** line is now calculated from remaining distance / Avg SOG ETA, falling back to SOG if Avg SOG is not set.
- Example: 26 NM remaining at 11.0 kn now displays about **2 hrs 22 min to go**, not 9 days.
- Manual ETA still controls the displayed estimated arrival date/time.

Unchanged:
- RTZ import
- coordinate parsing
- projection
- route geometry/order/progress
- map style/tile logic
- camera/flyover/export logic

Upload only:
- index.html
- README.md optional
