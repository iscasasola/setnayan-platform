## 2026-12-13 · fix(suppliers): a self-added supplier who joins from the couple's link reaches their day and their scanner

Walked end to end for the owner's own wedding: the couple adds a supplier by hand, shares the link, the supplier
claims it, the couple approves, and on the day the supplier scans each guest's QR pass (one donut per guest).

- **The day-of room now admits an approved claim (arm 4).** `fetchVendorRoomEvents` counted a booking only through
  the schedule pool, a supplier's Agree, or a Locked QR. An approved claim writes none of the three, so a paid,
  approved, self-added supplier saw no event in the Hub and the day-of page sent them to "not yet", with the scanner
  out of reach. Arm 4 admits the shop's booked row on an event where the couple granted the shop's claim ask
  (couple's side) AND the shop itself unlocked the event (`vendor_event_unlocks`, written only by the shop's own
  members through `unlock_vendor_event_free`; finalize runs it). Two sides, one booking, like arm 3.
  (`lib/vendor-room-reads.ts` `readApprovedClaimEventIds`, `lib/vendor-room-access-rule.ts`, `lib/vendor-room-access.ts`)
- **A claim link is spent once.** `applyClaimAutoLink` checked `pending` with a read, then marked the link claimed
  without a condition, so two people opening a forwarded link together both passed and the couple's Approve then
  refused. The link is now won by one conditional write before the ask is raised; a refused ask hands it back.
  (`lib/vendor-invite-actions.ts`)
- **A declined claim hands the record its link back.** If the wrong person claimed the link and the couple declined
  them, the spent link stayed `claimed` and `ensureAutoShareInvite` never made a new one, so the real supplier could
  not be invited. Declining now retires that claimer's link as `revoked`; the card makes a fresh link on the next share.
  (`app/dashboard/[eventId]/access-requests/actions.ts` `answerClaimAccess`)
- Guards: `lib/vendor-room-access.test.ts` (arm 4 rule + two-sided proof), `lib/the-claim-links-through-one-call.test.ts`
  (4 · spent once, 5 · a decline retires the link), `tests/db/a-self-added-supplier-scans-on-the-day.db.test.ts` (the whole walk in SQL under RLS).

SPEC IMPACT: None. This puts the shipped rulings into effect (DECISION_LOG 2026-10-20 "A CLAIMED SUPPLIER ARRIVES BOOKED IF PAID, ASKS FOR ACCESS ON ITS OWN"; 2026-09-25 / 2026-10-29 supplier claim scanner). No product decision changes.
