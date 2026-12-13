## 2026-12-09 · fix(supplier): the supplier side says what is true (live walk polish)

From the 9 Dec live walk (prod 9814061). No migration, no money logic.

- **M8 · the call time.** "Set your call time" blocks only while the day is ahead (0–7 days), never after it (`needsYouLevel`).
  - It never locks the chat (`NEVER_HELD_BLOCKERS` in `lib/blocker-hold.ts`).
  - It takes the screen once per event: the chat reads its own `chat_blocker_shows` count first.
  - "EVENT DAY SOON · Prepare for event day" is not drawn once The Day closed. That comes from the one event clock (`theDayClosed`, `lib/event-clock.ts`).
- **M7 · the Live redirect** no longer says "opens on <day>" for a day that is over.
- **M9 · the first-payment line** reads "Waiting for the first payment" (was "the the payment first payment").
- **M10 · the Pages hint.** For a booked supplier who does not run the event, it promises only what opens: "Their event card and your service's pages · view only".
- **M11 · "Their Nth event with you"** is counted from the asker's own chats with this shop (`nthEventWithShop`), never hard-typed as "2nd".
- **M12 · sending a quote** also refreshes the supplier's client page (the thread forwards there). The header and the inquiry card then show the quote.
- **M15 · Agree or Decline on a booking ask** refreshes the client page, so the "They asked to book you" layer closes.
- **M14 · a host's answer to a quote** refreshes the event page under the `?panel=` sheet, so "Accept quote" goes.
- **M13 · the host's list** (Suppliers tab and a shop's "in your list" card) says "Said yes · waiting for their quote" once the supplier accepted the inquiry, not "Asked · waiting".

Test: `lib/the-supplier-side-says-what-is-true.test.ts` (12).

SPEC IMPACT: None. These fixes make shipped screens say what is already decided. One new phrase: "Said yes · waiting for their quote".
