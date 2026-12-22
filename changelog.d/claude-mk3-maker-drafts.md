## 2026-12-22 · feat(makers): every maker keeps the design in progress until Send

- **Couples:** closing a maker before Send no longer loses the design. The Cake, Gown, Shoe, Jewellery and Bag makers keep the design in progress on this device. The next time the couple opens the same maker in the same chat, it opens on that design with a small line, "Picked up where you left off · Start fresh". Start fresh opens the maker from its usual start. Sending the design clears the draft.
- **Shops:** nothing changes. A draft never reaches the shop; only Send does.
- **How it works:** one shared helper, `lib/maker-design-draft.ts` (storage) and `app/_components/maker-design-draft.tsx` (the `useMakerDraft` hook and the line). It uses the browser's localStorage only, with no database table. A draft is keyed by maker, chat thread (one couple, one shop, one event) and where the design started: fresh, or the sent design / shared look it was opened from, so "Change my design" on one design never opens another's draft. Each maker reads a draft back through its own server check against the shop's current offer, so a draft the shop no longer allows is not restored. Drafts are kept 30 days. Previews and labs keep nothing. Just opening a maker leaves no draft.
- **Jewellery:** the draft is the piece being designed. The other pieces ticked for a set are not part of it.

Guard: `lib/maker-design-drafts-are-kept-until-sent.test.ts`. `a-page-arrives-in-one-piece.test.ts` lists the line as a layer that opens only on a press.

SPEC IMPACT: None. This adds no table and no server write.
