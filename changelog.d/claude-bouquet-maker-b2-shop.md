## 2026-12-22 · feat(bouquet-maker): the florist's library, prices and the design tables (plan B2, part 1 — not on sale)

Owner, 22 Dec 2026: "keep building the next versions of the makers".

- The florist's own Bouquet Maker library (`lib/bouquet-maker.ts`): the shapes it arranges with its own price per
  piece for S, M and L; the flowers and the colours it gets each in, priced per stem; baby's breath, the sampaguita
  garland, eucalyptus, ruscus, the three wraps and pearl pins, each per piece; whether an Expert bride may ask for any
  colour; how many pieces one order takes and a name on each; and the shop's "Logo on the floor" switch. A fresh
  library prices nothing (empty = not priced, never zero).
- The shop setup page (`bouquet-maker-panel.tsx`). No shop reaches it yet: the Bouquet Maker is still not on sale
  (`tool: null`), so a shop sees "The Bouquet Maker isn't on sale yet" and nothing saves. A Setnayan admin opens it
  from Admin › Studio › Makers › Bouquet Maker › Shop setup on the sample florist, with Save off.
- The server side rides the existing `supplierScan` dispatcher (`op: 'bouquet_tool'`, zero new actions): the library,
  the bride's open read (the florist's choices and her Mood Board colours, never a price), the send (re-checked
  against the florist's library, stored once, one message), the design card's read (the florist also gets a quote
  from its own list; unpriced parts are named, never guessed) and the florist's invite. Every shop is refused until
  the sale.
- The designer keeps to the florist's library: only the colours it gets each flower in, "Any colour" only when the
  florist allows it, pearl pins only when offered.
- Migration: new tables `vendor_bouquet_makers` (one row per shop) and `bouquet_designs` (no price column), both
  with RLS, read-only to signed-in members, written by the server only. No price row, fee or trial is touched.
- Her sent bouquet designs are in her personal data export (`bouquet_designs_sent`).

SPEC IMPACT: None (implements BOUQUET_MAKER_PLAN_2026-12-22 B2 as written; decisions listed in the PR).
