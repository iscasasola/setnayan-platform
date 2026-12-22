## 2026-12-22 · fix(makers): every maker reopens the couple's design with "Change my design"

- **One set of words on the couple's own design card.** The Cake and Shoe cards said "Change my design"; the Gown said "Open in Gown Maker", the Bag "Open in Bag Maker", and the Jewellery card "Open in Ring Maker" or "Open in Jewellery Maker". It is the same press in every maker (reopen this design, change it, send a new version), so all five now say "Change my design".
- **The Gown's shared-look card keeps "Open in Gown Maker".** That card is a look the shop shared, not the bride's own design yet, so it has nothing that is "my design" (`GOWN_CARD_WORDS.lookOpen`).

Guard: `lib/every-maker-says-change-my-design.test.ts`.

SPEC IMPACT: None. Wording only.
