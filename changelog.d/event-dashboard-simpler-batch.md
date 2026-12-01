## 2026-12-01 · feat(dashboard): the simpler event dashboard — one batch (Today + Guests + Suppliers + Hub)

Merges the four held PRs into one CI-ready batch, built to the approved drawing (`prototypes/event_dashboard_simpler_2026-12-01/index.html`, specs `0dcc3a8b` · dark `b0ae7d6a`; DECISION_LOG rows `ec4181db` and `4df4f68e`): #8640 Today, #8636 Guests, #8639 Suppliers, #8637 Hub — merge commits, in that order, then `origin/main`.

Fixes made in the batch:
- **Guests, desktop top row** — at ≥1024px on the List, search and Show & sort sit in the top row (`guests-screen.tsx` `thumbOnTop`, `.topThumb`); the lower row hides there. Phone is unchanged.
- **Guests ⚙ line** — reads "March, how guests get in, replies." (`lib/menu-settings.ts`); events without a march get `GUESTS_SHEET_NO_MARCH`.
- **One "no reply"** — `awaitsReply()` in `lib/guest-roster-view.ts` (invited, not replied) feeds both the Needs-you head and the count line's "N no reply" via the new `'awaiting'` reply filter. The owner's 2026-10-07 `hasNotAnswered` / `none` is unchanged for Home, the search word and the Map.
- **Hub** — Share icon is lucide `Share`; tool tiles are filled blocks, not `sn-tile` (template-score back to its baseline); `event-hub-tool-services.server.ts` registered as a Setnayan AI offer site.
- **Suppliers** — the book-by read moved to `lib/suppliers-face.server.ts` (`readStillNeededTaskDates`); dates come only from existing Planning Stage tasks, else "No date yet".
- Regenerated `lib/ugat/screens.generated.json` and `scripts/port-control-baseline.json` with their generators; the only removed controls are Today's board pieces cut by the drawing, and Event services moved to Hub › Tools.

SPEC IMPACT: None — implements the approved drawing and the 2026-12-01 decision rows already in the corpus.
