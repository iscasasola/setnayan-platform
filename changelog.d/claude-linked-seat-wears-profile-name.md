## 2026-12-03 · fix(event-hub): a seat its own person linked shows their profile name, on the guest pages too

The owner opened another couple's Event Hub as his own linked seat and was greeted "Not Fred? Switch account", using the name the couple typed. The 2026-09-30 rule says a linked row wears its profile's name, but only the host's guest list followed it.

- New `linkedProfileNamesForEvent` (`lib/linked-profile-names.ts`): the same answer as `accountNamesByGuest`, asked with the service role for one already-resolved event, because a guest page cannot read `event_members` as the caller.
- New `wearProfileNames` (`lib/formal-name.ts`): the same overlay as `withProfileName`, for lists whose rows may carry no id.
- Applied on the Event Hub (the viewer's own row, so the greeting, pass and "Not … ?" line follow it; their +1 seats; the entourage; the march), the "This browser also holds …'s invitation" line, the seat finder, and the seat pass with its table view.
- The couple's "Shown as" nickname is untouched (2026-10-20 ruling). The profile only wins when it has a first and a last name.
- Guard: `lib/a-linked-seat-wears-its-profile-name.test.ts` (7 tests). Two sabotages both turned it red. Two existing source pins were updated for the new shape.

Not covered (follow-up): Papic's "Tagged …" notice (its names come from a SQL function) and "taken by" credits in Memories.

SPEC IMPACT: None. This implements the existing 2026-09-21 and 2026-09-30 rulings on the guest-facing pages (owner restated 2026-12-03).
