## 2026-12-24 · fix(rsvp): an unsent reply survives a reload

Guest walk on a phone, 24 Dec 2026. A failed send already kept the guest's words. A reload in the middle of the reply, or opening the Terms and coming back, emptied the card.

- The reply card (the invitation's page and the Event Hub's sheet) keeps what the guest changed in the tab's own `sessionStorage` and puts it back when the card is drawn again. It then says "We kept what you filled in. Your reply is not sent until you press Send."
- The words belong to one guest of one event. A card for anyone else drops them unread, and so does "Not you? Switch". They are dropped after two hours, and once the reply lands. A reply the server refused keeps them.
- Only a box the guest changed is kept, so an old draft cannot undo a correction by the couple.
- The Terms tick, "They're coming" and the photo-tagging question are never kept. Those are asked again.

Guards: `lib/reply-draft.test.ts` (new), `lib/reply-send.test.ts`.

SPEC IMPACT: None.
