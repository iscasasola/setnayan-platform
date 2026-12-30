## 2026-12-30 · fix(dates): a saved moment is dated the Manila day · test(walk): the pages nobody had opened

- A payment checked before 8 AM read "reviewed" the day before (the couple's order, a supplier's booking fee), and so did the day an account deletion was filed, a photo consent was given, a hand-over link expires and a group chat was left. They cut the saved instant to its UTC day; they use `manilaDayKey` now.
- A booking-fee top-up raised in those hours read overdue on the supplier's screens while the database still held it until the end of the day. Both read the Manila day. No amount, due rule or price changed.
- The next payments on Home are listed from today in Manila, not the server's day.
- The whole-event walk now also: uploads a contract PDF from the supplier's phone and opens it on the couple's; opens the order and its receipt; opens every "About this service" page and the links to one detail; opens the supplier's own parts of the event; and turns two-step sign-in on for Setnayan's team and for a supplier who adds a way to be paid.

SPEC IMPACT: None

- **A contract's PDF opens.** The file was saved privately but every page linked to a public address where it is not, so
  "View / download" was a "not found" page for the couple and the shop. Each page now signs its own link
  (`lib/contract-file.ts`), for contracts already uploaded too, and only for a file in that shop's own folder.
- **"Switch Papic on" lands on the switch** — the Papic card in Memories. It opened the Event Hub's first scene.
- **A supplier's gift is remembered as seen when it is drawn**, not when it is queued, so leaving Home while its code is still loading no longer loses it
  (found by reading the code; the walk itself saw the gift play).
- The walk's stand-in storage sits on a port other programs do not borrow.
