## 2026-12-08 · drawing: the missing Phase 8 layouts for hosts, events and suppliers (plan only)

Drawings and a plan only. No app code is touched.

The consolidation plan (PR #8867, § 3 "Phase 8") lists the shared layouts that had no board yet. This adds them for the three areas the owner put first on 8 Dec: hosts, events and suppliers. Folder: `build-sessions/phase8-layouts-2026-12-08/`.

- **Eight boards**, each at 375 and 1440, in light and dark, with Full, Empty, Failed read and Loading:
  - the chat thread (host, supplier, event group, and the supplier's client page);
  - the one shop editor;
  - the one start flow (the host's creator and `/open-shop`);
  - the sample event;
  - the photo gallery;
  - the add-on or lock card;
  - the QR or share-link card;
  - the home dashboard.
- **Each board** lists the real routes it carries, shows the 6 Dec audit shots beside the proposal, and keeps the owner's function questions apart from look choices.
- **`index.html`** links the eight boards beside the 25 boards of 6 Dec and holds all 49 owner questions in one numbered list, each with a recommended answer.
- **`PLAN.md`** gives the build batches in the plan's order (supplier → payments and receipts → host → guest), the screens in each, and what blocks it.
- The boards reuse the 6 Dec generator from the specs corpus unchanged, so the tokens, frame and notes style match.

Nothing is approved yet. The sign-in door, pricing, public and admin layouts are not drawn.

SPEC IMPACT: None. These are unapproved drawings; no decision is recorded until the owner answers. On approval the boards move to the corpus `prototypes/` with a DECISION_LOG row.
