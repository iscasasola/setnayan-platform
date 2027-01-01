## 2026-12-30 · fix(shop): a saved card is used only while its person looks after the shop's payments

- Before each renewal the shop's saved card is checked: it is used while the person who added it is the shop's owner or one of its Shop Managers. Otherwise nothing is charged, the maker keeps its usual days, and the owner is told once in the app, with the reason in the renewal email they already get.
- The card's row says who added it, for the owner and the Shop Managers.
- A card that is no longer used can be changed or taken off while renewal is on. Taking it off turns renewal off.
- A renewal is billed to the shop's owner of today.

SPEC IMPACT: None.
