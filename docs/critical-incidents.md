---
summary: Incident history: 2026-06-11 cards collapsed to 2px (flex-shrink) and the image-importer token crash; none since the pm.designflow.app cutover.
kind: living
status: current
read-when: investigating a regression or deploy failure
---

# Critical incidents

Moved out of AGENTS.md. Load when investigating a regression or deploy failure.


### 2026-06-11 — Cards collapsed to 2px on the board
What happened: after the Prompt-B board rework, all task cards rendered ~2px tall (only the border), content hidden.
Impact: board unusable (caught in preview before anyone relied on it).
Root cause: cards are flex children in a fixed-height, scrollable column; default `flex-shrink:1` compressed them to fit instead of overflowing.
Recovery: added `shrink-0` to the product card so cards keep natural height and the column scrolls.
Current rule: the card's drag wrapper now prevents this instead of `shrink-0`; see `docs/quirks.md` "The board card needs its `DraggableCard` wrapper".

### 2026-06-11 — Image importer crashed (backend, but affected this app's images)
What happened: the historical ClickUp image importer died at ~800 products; image counts stalled.
Root cause: its periodic re-login sent the already-expired token, so the re-login itself 401'd.
Recovery: fixed to clear the token before re-login + retry; documented here because this app surfaces those images.

No production incidents since the app moved to `pm.designflow.app`.

