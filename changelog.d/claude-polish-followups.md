## 2026-12-04 · fix: polish follow-ups — Today's failed read, the tours, Portfolio on a desk

- **Today:** a failed read in the five-fact panel ("Couldn't read") wraps onto two lines in a narrow fact at 320–390 px instead of "Couldn't re…". Same words everywhere.
- **Tours:** the host journey's two Home stops ring "Needs you today" (the list took over the retired tiles and Now strip); Today's own tour drops its stops for the Now strip, the tiles' faces and the Prints line; the Papic tour stop moves to the one Papic card. `lib/spotlight-anchors-exist.test.ts` now fails a stop whose component no real page renders.
- **Portfolio:** the tab fills the frame from 701 (`tab:max-w-none`, as Customers › Clients and the Hub), no longer the phone column at 1280.

SPEC IMPACT: None — fixes to shipped screens; tour words follow the list that replaced the tiles (1 Dec 2026).
