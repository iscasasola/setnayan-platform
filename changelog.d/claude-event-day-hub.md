## 2026-12-08 · feat(event-hub): the day leads with your ticket; the day's second tab is Details

On the day of the event, a guest with a ticket now opens Live on a ticket strip: their name, their table and their party ("Table 7 · 1 + 1"), over one button, **Show my QR**, that opens the one ticket on Me (kept offline). A seat read that failed says "Couldn't read your table", never a blank. The strip draws no second QR (owner 2026-09-21, one QR); the full ticket stays on Me (owner 2026-12-07, Q1). The day's one button was "Show your ticket"; it is now "Show my QR" everywhere, the help article included.

The day's second tab reads **Details** (owner 2026-12-07, Q6) and wears Details' one icon, not the house. Its key stays `home`, so every old link still lands. The page opens on its title, "Details · Everything from your invitation, in one page.", on the day only. On the eve, the guest's checklist ends with one quiet line, "Tomorrow, here", and an "Open my ticket" link for a guest who has one.

Where the drawing (`qr_ticket_and_event_day_2026-12-07_fable.html`, C1–C3) met an older ruling, the older guard was kept: no QR thumbnail on the strip (one QR, 21 Sep), the title is "Details" with no date line (the removed "Event details" card, 24 Oct), and the eve line does not promise stubs until the claim stubs are live. Held by `the-day-leads-with-your-ticket.test.ts`; `every-stage-is-todays-page.golden.json` re-recorded for the five day-of cases ("Home" → "Details", the Details title).

SPEC IMPACT: Covered by the DECISION_LOG row 2026-12-08 "EVERY SCANNER GIVES THE GUEST A CLAIM STUB" (Q1, Q6), Setnayan-specs PR #81. No new ruling.
