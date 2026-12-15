## 2026-12-15 · fix(host): the 18 Dec host walk — Memories keeps its "Needs a look" door and whole keepsake words on a phone, the schedule sheet's foot keeps its gutter, and a press with no signal is said in place

QA walk of the host dashboard (everything but Guests and the seat plan) for the first wedding. The real components were
bundled with esbuild on the dev labs' fixtures (the production UI face loaded) and walked in Chromium at 390 × 844
(touch) and 1280 × 800 (mouse). Notes and before / after pictures: `build-sessions/2026-12-15-qa-host/`.

**Real breaks, fixed (each with a guard that is red on `main`):**
- **Memories › "Needs a look" never falls off the top row.** The count and the button were one truncated line, so at
  390 px ("64 photos · Needs a look 3" is 152 px in a 142-px cell) the browser replaced the whole button with "…" —
  the host's one door to the held-back photos could be neither read nor pressed. The count now gives way and the button
  keeps its width (`event-memories-gallery.tsx`). 🔒 `app/_components/memories/the-needs-a-look-door-never-truncates.test.ts`
- **The keepsake row reads its whole words.** Since the fifth door (Countdown, 7 Dec) five strictly equal columns left
  57 px a word at 390 px: "Thank Y…" and "Countd…". From 360 px a column is never narrower than its word; with room the
  columns are equal exactly as before (`memories-keepsake-row.tsx`). 🔒 `the-keepsake-words-are-whole.test.ts`
- **Add a moment's Cancel · Add moment keep the sheet's gutter.** `ScheduleSheet`'s pull-out rule for a tapped moment's
  own answers (`[data-sheet-body] [data-sheet-foot]`) also matched the sheet's own foot since the shared `Sheet` marked
  its scroller `data-sheet-body` (18 Nov): the buttons touched both screen edges and the sheet scrolled sideways (410 px
  in 390). Scoped to the sheet's own body — every `ScheduleSheet` with a `SheetFoot` (Add a moment, Add a step, the
  Sets sheet, Lock a deal) gets its gutter back. 🔒 `schedule/the-schedule-sheet-foot-keeps-its-gutter.test.ts`
- **A press whose request never answered is said in place — it never takes the host's screen.** The owner's rule of
  11 Oct ("make sure requests does not cause a crash") was held for the Maker only. The same scan over what a host
  touches on the day found 60 presses that await a server action inside a transition with nothing to catch it; with no
  signal each replaced the whole page with the app's error screen (walked: My list's ★ with a failing request — the
  list was gone on `main`, a toast with Retry here). 42 are now caught, each with its own words and its existing
  refusal path: Memories › Tag (it reads on open) · Chapter · the bulk Tag and Chapter sheets; My list's ★ and "open
  your record"; a booked supplier's record and Nudge; the record sheet's Save and Add; "Add a supplier yourself";
  Create their link; Record a payment (both sheets — "We couldn't confirm the payment was recorded. Check the payments
  here before recording it again."); a change order's propose / answer / withdraw; Confirm receipt; a supplier's photo
  approvals; New message and Ask for a quote; Withdraw an ask; the day's "Email call times"; the photo wall's switches
  and mode; the story queue; and Live Watch — every control-room cut, Go live, End, and a camera's new link.
  18 planning-time presses (building a set, asking to book) are listed with ceilings, not touched this close to the day.
  🔒 `app/dashboard/[eventId]/a-failed-press-never-takes-the-hosts-screen.test.ts`

No migration, no money or sign-in logic changed: every fix is layout classes or a `.catch` that feeds the refusal branch
the press already had.

SPEC IMPACT: None. Puts shipped rulings into effect (owner 2026-10-11 "make sure requests does not cause a crash";
the Memories top row and keepsake row as approved 2026-11-20 / 7 Dec; the one schedule pop-up of 2026-10-31).
