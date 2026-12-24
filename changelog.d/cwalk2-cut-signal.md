## 2026-12-24 · fix(chat): a lost signal keeps the quote, and never takes the screen from a booking answer

- Send quote closed its card before the quote had gone. With no signal the whole quote was dropped and nothing was said. The card now stays open, keeps every line and says the signal was lost; it closes once the quote has gone. The same for a new version, a meeting, a recount, a counter, a payment ask, a form and every other chat card.
- "Agree and book", "Turn it down", a change's Accept and Decline, an appointment's answer, "Book this deal", the full quotation and the review form: with no signal the error page replaced the screen. The answer now stays with one line under it.
- Agree and book from the chat's full-screen ask: when the answer was no ("Every booking needs at least 1 gift. Buy one"), the reason sat behind that screen and the press read as nothing. The reason and its link now show on the ask itself.
- The shop reads the couple's place by name ("Central Visayas", never "c-visayas").
- My list: a shop with no photo shows its letters, not a blank square. "Undo" beside a booking ask sits on one line. A quote's opening line no longer ends in two periods.
- Shop › Today with nothing to do says "New asks wait in Clients", where they are.

SPEC IMPACT: None.
