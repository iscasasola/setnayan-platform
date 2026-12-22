## 2026-12-22 · fix: seat plan — the Grid's toolbar fits a phone in Edit ("Tips" was off the screen)

From the couple and guest walk (22 Dec 2026, /dev/guests-lab › Plan › Edit at 360, 375 and 390).

- In Edit the Grid's toolbar adds "‹ 2D", and the row needed about 400 px: every tool was `shrink-0`, with fixed gaps and two dividers. "Tips" sat at 359–400 px on every phone. It was half gone on an iPhone mini and wholly off a 360 Android, and nothing scrolled to it.
- Below `sm` the row now drops its two dividers and its gaps, and "‹ 2D" and the not-seated count take less padding. Every tool keeps its 44 px target. Measured after: Tips ends at 356 px on a 360 phone. A narrower screen scrolls the row sideways rather than losing a tool. From `sm` up nothing changes.
- **Guard:** `lib/the-grid-toolbar-fits-a-phone.test.ts`.
- No migration. No new server action.

SPEC IMPACT: None. A fix to a shipped screen.
