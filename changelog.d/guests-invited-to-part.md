## 2026-11-30 · feat(guests): see who is invited to each part of the celebration, with a count per part

Owner, 30 Nov: "i need to be able to see everybody who will go to each part and get their individual counts" · "this also applies to the services each supplier sets their chapter to".

Guests › ≡ Show & sort gains **Invited to** under +1s: All parts · Ceremony · Reception · Cocktails · After-party · Rehearsal dinner, each with its count. The counts follow the Show and +1s picks, so Show: Coming + Invited to: Reception is who will go to the reception. It counts as one applied, Clear all drops it, and it is kept in the address (`?ginvited=`). The list now carries each row's `invited_to_blocks` (the parts only); `the-list-sends-only-what-it-draws.test.ts` is updated, not removed. With a part picked, the header's counts (guests · coming · can't come · no reply) are that part's people; "Send N invites" and the Guests tab stay the whole list. A saved empty list means "none", exactly as the guest card draws it.

On the booked supplier's "Which chapters will they serve?" list each chapter shows its guests: Ceremony → Ceremony; Cocktail + Reception → Cocktails or Reception (each person once); Reception → Reception; After Party → After-party; Prep and chapters the couple adds show no count. New guard `lib/the-list-filters-by-invited-part.test.ts`. No migration.

SPEC IMPACT: None — Guests filter and booked chapter list only; mapping approved by the owner on the 30 Nov drawing.
