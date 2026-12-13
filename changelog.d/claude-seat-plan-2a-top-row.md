## 2026-12-11 · feat(guests) 2a: one tool row, one headline, one set of words

Seat plan part 2a, items 5–7 (spec #8979; drawing `toprow`). Builds on items 1–4. No migration.

- **One tool row:** Guests | Seats · Select · Show & sort · ⚙.
  - Every round is the grey 44 px `ActionButton`; a round that is on fills in.
  - Show & sort carries a count while a filter is on.
  - The page's ⓘ moved into ⚙ as "Help with this page". A viewer with no ⚙ keeps it in the row.
  - Inside the seat plan's People step, Show & sort stays beside the search. The plan's ✕ · changes · Done · ⚙ row is untouched.
- **The headline:**
  - The bar's parts and the words are drawn from one list, so each status has one colour and one place in the order: coming · to invite · no reply · can't come.
  - "Can't come" is a quiet neutral, never red. A count of none is left out of both.
  - Every status colour is at least 4.6:1 on the light page and 4.5:1 in dark, and the greyed per-guest line is over 3:1. The guard works this out from the real tokens.
  - Each count taps to show exactly those guests.
  - **"All parts ▾"** moved here from Show & sort. Picking a part makes the number, the bar and the counts that part's.
  - **The per-guest suppliers** moved here from Show & sort as one quiet line, "Catering · 2 plates", counted inside the picked part. Each supplier is a door to the guests it counts.
  - With no supplier priced per guest, the line is greyed, never hidden (owner, 13 Nov). A failed read says "couldn't read".
- **One set of words:** coming · can't come · to invite · no reply, from `GUEST_STATUS_WORDS` (`lib/guests.ts`).
  - The Show filter, the List's reply headings, the Map's count doors and the bulk "Set reply" menu all say them.
  - Every Show option and every part shows its count ("Coming · 116", "Reception · 4"), read from the headline's own `rosterStats`.
  - The per-part "N going · M not replied" line (`invitedTallyLine`, `invitedTally`) is retired.
- **Guard:** `lib/one-set-of-guest-words.test.ts`. One reader and one set of words for the headline, the picker and the Show filter; one colour per status.

SPEC IMPACT: None. This builds the approved 2a scope (spec #8979, DECISION_LOG 10 Dec rows) and makes no new decision. The per-guest line stays greyed, never hidden, while no supplier is priced per guest: the owner's 13 Nov rule stands (controller, 11 Dec).
