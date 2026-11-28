## 2026-11-29 · fix(supplier): wave 1 — one badge goal, the ended ask on Clients, no stand-in host names

- **S1 · the Analytics badge ring says the shelf's goal.** The ring under "What couples say · your badges" climbed the
  service-card medal ladder (`MILESTONE_THRESHOLDS`, first step 10) while the Shop shelf and header said "Bronze at 5
  bookings". The ring now reads the new `badgeGoal('completed_bookings', …)` (`lib/shop-badge-shelf.ts`) — the same
  helper the shelf tile and `shelfNextBadgeLine` are built on, over `SHOP_BADGE_STEPS.completed_bookings` (owner,
  15 Nov). It counts "bookings", not "events". No new constant. 🔒
  `app/vendor-dashboard/performance/the-badge-ring-says-the-shelf-goal.test.ts`.
- **C5 · Clients names a booking ask that ended.** `customers-roster.tsx` `rowLine` draws the pipeline's `askEnded.line`
  ("Asked to book · you did not answer in …") before the Holding / Talking lines, so the supplier and the couple read
  one status. 🔒 `app/vendor-dashboard/customers/the-roster-names-an-ended-ask.test.ts`.
- **S4b · an unnamed host is "Host", never "S— / Someone —".** `readSupplierEventLines` builds its name map through
  `hostNameOf` (`lib/supplier-event-lines.ts`), which runs `realNameOrNull` (lib/no-name) on the display name, then
  the first name. 🔒 `lib/a-host-with-no-name-is-still-a-host.test.ts`.

SPEC IMPACT: None. Wiring fixes that bring the code in line with existing rulings (DECISION_LOG 15 Nov, the
completed-bookings steps; RW-64, no stand-in names).
