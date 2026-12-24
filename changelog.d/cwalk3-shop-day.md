## 2026-12-24 · fix(supplier): dead, doubled and hidden controls in the supplier's day on a phone

Found by a walk with real taps at 390 px, with the signal cut on the main saves.

- **"Update this quote" and "Send a new quotation"** changed the address and left the chat on screen. A link to another page of the same client now turns to it, as the menu does.
- **Send quote with no signal** said its line behind the bar that holds the button, so the press read as dead. The line stands in the bar.
- **Send quote was covered** by the round "Ask for payment" button in the client's Book & Budget. The round button steps down while the quote's bar is up.
- **One booking ask, one bar.** "They asked to book" was drawn twice, one line apart.
- **Accept the update** landed, and the couple's card still offered Accept; pressed again it said it had not gone through. The cards are read again when the page is.
- **"What changed"** no longer tells the couple an unchanged line was added and dropped.
- **The booking ask's panel** keeps the page's side room.
- **A host with no name yet** is an "H" in the shared chat, never an empty dot.
- **Share and the Online switch on a service card opened the Card Maker.** Since 11 Dec the card's own link was drawn over them. The card uses the face's one door, under its buttons.
- **A supplier page was drawn twice** on some loads (React #418, 3 loads in 13 here): the layout's slot for risen pages stood directly in an element, and arrived late. It, and the page inside the entrance wrapper, now sit in a step of their own (`Arriving`, `components/page-enter.tsx`).
- **A new inquiry has one answer bar.** Decline, Ask a question and Accept stand on the ask; the second "Talk to them / Decline" shows only when the ask could not be read.
- **The month** keeps its side room in the sheet, brings a tapped day into view, and no longer opens over "Booking from outside added."
- **"Show clients from this day"** closed the month and did nothing: the sheet's step back undid the move.
- **A refused Online switch** said why, and "Something went wrong — please try again." over it. The general line now waits 1.2 s for the page's own.
- **A blocked day** says "Not available" once, not "Not available · Not available".
- **The Home button on a shop's public page** sits in its bar, not against the top edge.

Guard: `app/_components/picked/the-shops-day-on-a-phone-holds.test.ts`, with new cases beside the quote bar, the quote versions and the dropped-request guards. No migration, no new server action.

SPEC IMPACT: None.
