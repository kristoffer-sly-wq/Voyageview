# Voyage View Fast Canvas V63 — Simple Current Position Camera Mode

Changes from V62:
- When **Use smooth route-following camera** is unchecked, video export/preview no longer freezes on a fitted route view.
- Disabled smooth mode now uses a simple TV-friendly camera sequence:
  - full-route overview
  - zoom to current vessel position
  - hold on current position
  - zoom back out to the final route overview
  - optional end hold
- Route-follow flyover behavior is unchanged when smooth route-following camera is checked.
- Route drawing in simple mode shows the sailed route immediately instead of animating the orange route fill.
- Timeline text now changes to describe the simple mode when the checkbox is off.

Unchanged:
- RTZ import
- coordinate parser
- map projection
- route geometry
- rhumb/progress calculations
- Marine Map tile stack
- video export loop
- Solstad logo sizing
