## 2026-12-17 · feat(seating): a chair's "Seat a guest" can add a new guest, asking first

Owner, seating a live wedding from an open table's chair: *"if the name is gone, it can also add a guest but must have
a question, add this, and the details we need for its quick add similar to guests"*, then *"the same search bar"*.

- When the picker's "Find a name" box matches nobody, the same box offers **Add “…” as a guest?**. A tap only asks:
  the question ("Add “…” as a new guest and seat them in chair N?"), then the Guests search bar's own word bar
  (`AddWordChips`: the preview line and the Side · Plus · Group · Role chips), with Add as the yes and Cancel beside it.
  Enter asks first and never adds silently.
- The write is the Guests list's own queued add (`queueTypedGuest` → `addSingleGuest`). The Guests screen hands it
  down through a new context, `guests/_components/guest-add-door.tsx`, with its sticky picks. There is no new form, server
  action or schema. A viewer who may not write, or the plan outside Guests, gets no door, and the picker only finds
  names as before.
- Honest states: "Adding …" while the write is out. A refused or failed add says why in the picker, with Try again
  and Let go, and is never drawn as seated. Only a saved add reaches the plan.
- Once the page has read the new guest back, they take that chair through the shipped single-guest seat
  (`seatFromOpenTable` / `seatGuestHere(table, guestId, seat, [])`), as a waiting change sent on Done. If somebody else
  took the chair meanwhile, the plan says so and nobody moves. If the add's own auto-place already put them there, that
  is said too.
- A typed name somebody already has (seated, or not coming) is said, never offered as a second copy. This uses the room
  grid's own guard (`gridGuestNamed`).
- The open table's chairs keep their picker when everyone coming is seated, so a new name can still be added there.
- Tests: `seating/_components/a-chair-can-add-a-new-guest.test.ts`. One guard was re-aimed with a dated note:
  `lib/the-plan-opens-to-look.test.ts` now expects `comingUnseated.length > 0 || canAddFromChair`.

⚠ Deploy freeze: merge after noon on 19 Dec 2026, never before (a live wedding on 18 Dec).

SPEC IMPACT: None (extends the shipped seat picker with the shipped Guests quick add; no new decision).

- CI: `the-date-floor-is-said-beside-the-date.test.ts` asserted the picker did NOT start on 2026-12-19, which with the floor off is "today" on 19 Dec 2026 — red for every PR that day. It now asserts the picker starts today.
