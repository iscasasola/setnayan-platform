### Gown Maker · the bride's Fabric step lists the shop's own cloths, and the mannequin wears their pattern

- Fabric step (approved drawing `build-sessions/gown-fabric-picker/drawing.html`, owner 2 Dec 2026): under the fabric type menu, "Cloth from <shop>" lists the shop's cloths of that type, "Any <type>" first, in a Sheet. The pick sets `fabricRef`. No price is shown.
- Stage: `GownFigure3D` takes the cloth's repeat tile and its true size (`fabricTile`, `gownShopTileOf`), loads it lazily inside the stage chunk and prints it through the fabric-photo path. A plain cloth, or a tile with no size on record, makes no request.
- Honest states: pattern loading (a quiet line), pattern failed (one line and Try again), no own cloths (the menu is not drawn), cloths not read ("Couldn't read the shop's cloths" and Try again).
- Data: the "open" read returns `cloths` (photos as URLs, colours, `tileCm`), public columns only.
- Includes the tile-size migration branch (`claude/gown-tile-size`, #8665) by merge.
- Not yet reachable by a bride: no product screen opens the designer from a chat today (only the admin preview and the lab mount it).
- Lab: `/dev/gown-maker-lab?view=cloths&body=plain|pattern|loading|failed|none|unread` and `?view=surface&fx=shoptile`. Dev script `scripts/gown-shot-sheet.mjs`.
- Guards: `lib/gown/cloths.test.ts`, `lib/gown/fabric/shop-tile.test.ts`.

SPEC IMPACT: Yes. The approved drawing `build-sessions/gown-fabric-picker/drawing.html` (Fabric step with the shop's own cloths) is to be filed in the corpus `prototypes/` with a DECISION_LOG row by the parent or controller session; this session cannot write there.
