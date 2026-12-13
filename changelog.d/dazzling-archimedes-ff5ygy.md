## 2026-12-08 · fix(words): tour date rolls; eight untrue lines removed (Phase 8 Q6/23/24/36/37/40/44/47)

The owner's 8 Dec answers to the Phase 8 layout questions (PR #8892, `build-sessions/phase8-layouts-2026-12-08/index.html`). Words and one read-time date only: no layout change, no migration, no database write.

- **Q23 · the tour's date rolls.** `/tour` read the sample row's stored `event_date` (12 Dec 2026), which slides into the past next week. The one sample read (`app/tour/_lib/sample-event.ts`, `readSample`) now returns the rolling day from `sampleEventDate` in `lib/sample-event/date.ts`, the same rule `/sample` uses (always about three months away, on a Saturday, Manila clock). No second rule; the row is never written.
- **Q24 · Explore:** "Walk through a real wedding" → "Walk through a sample wedding".
- **Q6 · chat:** "Our team reviews every report within 24 hours." → "Our team reviews every report."; "Couples are told to report a supplier who asks for these." → "Hosts are told to report…".
- **Q36 · Live Watch page:** the "Web V1" fallback pill and the "Build state … streaming infrastructure comes online" line are gone. Before purchase the hero shows no pill.
- **Q37 · Live Watch fine print:** "no refunds: if you cannot use it, its value becomes Papic credits for this event" is removed from that page.
- **Q40 · Alaala:** the retired Music Maker (`pakanta`) chip is removed.
- **Q44 · retired Video booth template:** the "Physical X-mark floor sticker (… shipped 3–5 days)" line is removed.
- **Q47 · Refer a couple:** "Your perk is on its way" → "Their first payment went through"; "You both received a perk" → "Booked their first service". No perk is named.
- **Guards:** new `lib/untrue-lines-stay-gone.test.ts` (one test per item, each seen red when its line is put back); `lib/alaala-chip-keys.test.ts` gains "the retired Music Maker chip stays gone".

SPEC IMPACT: None. It applies the owner's 8 Dec answers recorded on PR #8892; no product rule changes.
