## 2026-12-31 · feat(wake): the printed invitation says "The Pallbearers" on a wake

Owner request: "Rename entourage to pallbearers on the printed invitation too." On a wake:
- **The Entourage card:** its heading and continued pages read "The Pallbearers". Its empty line reads "Your pallbearers print here…".
- **The Our Day poster:** its rolls heading reads "The pallbearers", and so does the builder's toggle.
- **The prints list:** names the piece "The Pallbearers".

The print set already read the wake's solemn register to print "In loving memory of". It now hands that register to the layout (`PrintSetData.solemn`), and every word comes from `entourageWord`.

SPEC IMPACT: Wake prints. The Entourage card and the poster's rolls are "The Pallbearers" on a wake.
