## 2026-12-16 · fix(host): every host press with no signal is said in place, an open ⓘ never widens a phone page, and a supplier's ask never hides its own moment

Finishes the 15 Dec host walk (`build-sessions/2026-12-15-qa-host/`) before the 18 Dec wedding.

**Real breaks, fixed (each with a guard that is red on `main`):**
- **A press whose request never answered is said in place — the rest of the host's presses.** The 18 planning-time
  presses left with ceilings on 15 Dec, and every such press in the host's other folders, awaited a server action in
  a transition with nothing to catch it: with no signal (or as a limited helper, whose refusal is THROWN) the whole page
  became the app's error screen. Now each says "We couldn't reach Setnayan — nothing changed. Check your connection and
  try again." (or its own refusal line) and lets go of its pending state. Suppliers: Add to build / Remove, Change pick,
  ↩ Undo and ✓ I'm done after a booking, the count rule's Done, Book now / Dismiss on a proposal, Fill my set from
  quotes · Find more options · Add, Suppliers ⚙ rows, Clear candidates, a category's Save; guest setup's Lock / Unlock
  guest list; chat's "I agree" (coordinator access) and a decision's Close; Guest columns' Approve / Return; Pakanta's
  music notes; the Save-the-Date's Render; Event details (the form, the event kind, Pricing, People with access — each
  area, the coordinator switch, a guest's access, Add a person); account Life story, Life Flash's Remember; People (add,
  follow, invite, resend, labels, ask to a samahan). Walked in a bundled lab with every request failing: 8 presses showed
  the error screen on `main`, all 8 say it in place here (chat's "I agree" already said it — the browser client
  answers a dropped request with an error — and is wrapped so the guard can hold it). The guard's STILL_OPEN list is empty and its scope grew to
  `app/_components/chat`, Guest columns, Pakanta, Save-the-Date, Details, guest setup and the account's People /
  Life Flash / Life story. 🔒 `app/dashboard/[eventId]/a-failed-press-never-takes-the-hosts-screen.test.ts`
- **An open ⓘ by the right edge no longer widens a phone page.** `<InfoTip>` slid its bubble back on screen with
  `translate`, which moves only the picture: the box stayed past the edge, and on a phone the page grew to 487 px in a
  390-px screen while Budget › "About Agreed" was open (fixed bars laid out 487 wide). The nudge is now a margin, set
  before paint; measured after at 360 and 390 px: page = screen, bubble 16 px inside both edges, same place as before.
  🔒 `lib/a-closed-tip-takes-no-room.test.ts`
- **A supplier's "asks · start …" never covers the moment it asks about.** On the day rail an overlapping ask is drawn
  over one half; it was always the right half, so an ask about a moment in the right lane (beside another) hid that
  moment whole and it could not be tapped. It now takes the other half (`requestGhostSide`).
  🔒 `lib/an-ask-never-covers-its-moment.test.ts`

No migration, no money or sign-in logic changed: `.catch` on the awaited press feeding the refusal line it had (a short
alert line where a press had none), one CSS property moved, and one class choice on the rail.

SPEC IMPACT: None. Puts shipped rulings into effect (owner 2026-10-11 "make sure requests does not cause a crash"; the
ⓘ stays on screen, Build 5 Lane R 2026-11-10).
