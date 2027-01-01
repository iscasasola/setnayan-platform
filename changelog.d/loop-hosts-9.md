## 2026-12-30 · fix(event-hub): a wake's What-guests-see gifts row says "Abuloy"

A wake's "What guests see" table (Home's Parts of the page and the Maker's sheet) called its gifts row "E-Gifts", while the same event's Details calls it "Abuloy" (`giftsLabel`, from `profileSetup(profile).giftsMode`). The table now takes the type's word: Abuloy, Ambag or Donations. A wedding, or any type whose word is "gifts", still reads "E-Gifts".

SPEC IMPACT: None.
