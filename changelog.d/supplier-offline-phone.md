## 2026-12-05 · feat(supplier offline): part C — the phone (the queue, the main service worker sends it, the desktop app says offline)

#8284, split in three (owner, 5 Dec): A the database and the server engine · B the doors · **C** the phone (this PR). C is behind its own switch, `NEXT_PUBLIC_SUPPLIER_OFFLINE_ENABLED` (off unless set), and limited to the supplier's two of the 5 places (owner 24 Nov, restated 6 Dec): merging it turns nothing on.

- Every supplier action made with no signal (schedule, clients and leads, notes, message drafts, bookings, payment records, gifts) is kept in the SHIPPED offline queue (`lib/offline/`, a `supplier` store) and sent when the signal returns to `/api/offline/supplier-sync` (part A). With the app closed (Android), the main service worker sends it itself; `sw-offline.js` is retired.
- R14: a booking made offline counts on that phone at once (`localSlot`): the time reads "Booked · not confirmed yet", a full day reads full, and the QR's free-time check, "To collect" and the gift balance read the same copy plus queue.
- Offline client QR: each phone makes a non-extractable ECDSA P-256 key once online and registers only its public half; offline every QR gets a new random code id signed by the phone, with no personal data. Signing out wipes the phone's queue, keys and answers.
- Teammates see "last seen" and held dates, never a count of another phone's changes (R5, corrected).
- A message written offline may carry a file: kept on the phone (the one way bytes are kept offline, shared with Papic), sent the shipped chat way once back online, uploaded once.
- The desktop app with no connection says "You're offline · Check your connection, then try again", with Try again, instead of a blank error page.
- A couple who scans a Booked QR on a day the shop's team holds for expo mode reads the closed-day sentence, not "Something went wrong" (the last couple door B did not cover).
- The holder can still book their own held day: the supplier's yes runs on the signed-in client, so the hold sees who wrote it; a caller with no session never reaches it (PGlite test 12). Guard `lib/a-held-day-reads-closed-to-the-couple.test.ts` pins the couple's words for a hold.
- Offline stays in its places: with the switch on, a phone keeps a change only at an expo (the member's own live hold covers today) or on an event day (the shop has a booked event today). Anywhere else it reads "This needs internet. Offline works at an expo and on an event day." The phone registers no QR key and claims no dates with the switch off (`lib/supplier-offline/places.ts`, guard `lib/supplier-offline/offline-is-limited-to-its-places.test.ts`).
- Guards `lib/supplier-offline/the-supplier-works-offline.test.ts` (every supplier action is decided), `lib/offline/the-queue-is-sent-with-the-app-closed.test.ts`, `lib/offline/a-file-written-offline-goes-once.test.ts`, `lib/offline/the-desktop-app-says-offline.test.ts`.

SPEC IMPACT: None. Builds the 24 Nov rulings (offline LIMITED to 5 places, staged; DECISION_LOG 63ce4ef9) and the controller's review #2 on #8284; no product decision changed.
