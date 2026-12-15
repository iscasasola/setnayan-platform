## 2026-12-15 · fix(supplier): three faults a supplier would meet on an event day (QA walk)

A walk of the supplier side before the 18 Dec wedding: every test in the area (324 files, green), 126 lab states of the shipped components opened at 390 × 844 touch and 1280 × 800 mouse, the Papic camera, the scanner and the crew list driven by hand, and the public supplier pages read live. Report: `build-sessions/2026-12-15-qa-supplier/REPORT.md`.

- **The crew list follows the server.** `CrewPanel` seeded its rows from `passes` once and never read the prop again, so the re-read after each save was drawn into nothing: a phone that scanned the crew QR while the page was open never appeared until the supplier left the page and came back. The list now takes each fresh server answer (never over a save still on its way), and while the crew QR is live it asks again every 15 s while the page is looked at — the same beat the waiting phone keeps.
- **The Papic camera's words match its rule.** The tool's line in the Hub and its how-to said "It spends your Papic credits for this event." A supplier's capture has spent nothing since 23 Nov (the plan sets the limit). It now reads "It spends no Papic credits — your plan sets how many."
- **The camera's limit line fits a phone.** "7 of 10 photos at this event · Go Plus for unlimited" sat in a pill that could not shrink; at 390 px it ran 17 px past the right edge and squeezed the plan pill to 20 px. The pill now takes the room that is left and breaks onto a second line.
- Guard: `app/vendor-dashboard/on-the-day/the-day-of-hub-holds-on-the-day.test.ts` (4 tests, all red on `main`).

SPEC IMPACT: none — no rule changed. The crew list's 15-second re-ask is new behaviour on an existing screen (it mirrors the waiting phone's); the Papic capture line now states the 23 Nov rule already in the DECISION_LOG.
