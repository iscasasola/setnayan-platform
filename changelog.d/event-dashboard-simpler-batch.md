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

## 2026-12-02 · fix(guests): "No reply" means invited guests who have not replied — everywhere

Owner, verbatim: *"yes, invited guests only everywhere"*. Every "No reply" now reads the one function `awaitsReply()` (`lib/guest-roster-view.ts`) through the one filter key `'none'`. A guest still to invite is "to invite", never "no reply". The old `hasNotAnswered` is gone; its building block `unanswered` is private, and the `'awaiting'` key folded back into `'none'`.
- These now read the one count: Home's "no reply" tile; `homeFacts` (where `noReply`/`coming` are now required, so there is no `GuestStats.pending` fallback); the "no reply" search words; the Show & sort "No reply" option; the Map's ? door; the Guests count line and "Needs you"; and the share sheet's check-in count.
- The Event Hub's "Still quiet" / "N guests have not replied yet" (`launch/page.tsx`) is invited − replied from `rosterStats`.
- The receded dashboard's RSVP bar, summary and "N guests haven't replied yet" line (`event-dashboard.tsx`, `lib/rsvp-segments.ts`) now take the list's split. They gain a "to invite" segment.
- The /activity feed's "awaiting RSVP" (`lib/activity.ts`) now uses the same function.
- New guard `lib/one-no-reply-everywhere.test.ts`, mutation-checked three ways.
- Suppliers › Booked: the count line's "waiting for your first payment" and "needs a chapter" words were written twice (the face had copied them); they are now one copy each (`booked-body.tsx`), which brings the vendors page's template score back under its baseline (68 → 64; the face's copy had raised it from 66).
- Still open: a supplier's view of the couple's guests ("N no reply" in `lib/their-event.ts` / `their-event-parts.tsx`) reads the database brief `get_vendor_event_brief`, which counts every pending row. It needs a brief change.

SPEC IMPACT: None — implements DECISION_LOG 2026-12-02 "OWNER — "NO REPLY" MEANS INVITED GUESTS WHO HAVEN'T ANSWERED, EVERYWHERE." (specs `14e377a4`), which supersedes the 2026-10-07 "not answered" definition.
