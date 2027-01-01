## 2026-12-31 · feat(wake): the printed invitation says "The Pallbearers" on a wake

Owner request: "Rename entourage to pallbearers on the printed invitation too." On a wake:
- **The Entourage card:** its heading and continued pages read "The Pallbearers". Its empty line reads "Your pallbearers print here…".
- **The Our Day poster:** its rolls heading reads "The pallbearers", and so does the builder's toggle.
- **The prints list:** names the piece "The Pallbearers".

The print set already read the wake's solemn register to print "In loving memory of". It now hands that register to the layout (`PrintSetData.solemn`), and every word comes from `entourageWord`.

SPEC IMPACT: Wake prints. The Entourage card and the poster's rolls are "The Pallbearers" on a wake.

**Change notes too** (owner: "Rename it in the change notes too"). The Maker calls the entourage section "Wedding March", so on a wake its drafted moves, section headings and style read "Wedding March · …". They now read "The pallbearers · …". That covers the Apply sheet, the change history, the Pro sheet and the held list after a refused Apply. The live state the notes read now carries the solemn register (`HubLiveState.solemn`).

**The march's own name on other events** (owner: "Match the entourage march name on debuts too"). On a debut, birthday or any other celebration, those change notes said "Wedding March · …". They now read "The entourage march · …", the name Guests › March already gives that section. Weddings keep "Wedding March", and a wake reads "The pallbearers". The rule is `marchWord` in `lib/entourage-word.ts`, and a test keeps it equal to `wholeMarchLabel`.
