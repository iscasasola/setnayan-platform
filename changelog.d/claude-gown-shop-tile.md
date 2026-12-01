### Gown Maker · a shop's cloth tile reaches the 3D stage (stage end only)

- The stage takes a shop's repeat tile and its true size (`fabricTile` on `GownFigure3D`, `gownShopTileOf` in `lib/gown/fabric/shop-tile.ts`), loads it lazily inside the stage chunk and prints it through the fabric-photo path. A plain cloth makes no request. A tile that does not arrive leaves the stock weave.
- NOT wired to real data yet, on purpose: `vendor_gown_fabrics` stores no tile size (the scan works it out with `gownSwatchCm` and drops it at save), and the designer has no step where a bride picks a shop's own cloth. Storing the size needs a migration, so this PR stops there.
- Lab: `/dev/gown-maker-lab?view=surface&fx=shoptile` (`&body=close`, `&body=fail`); the "others" view stacks at 375 px.
- Dev script `scripts/gown-shot-sheet.mjs`: before / after proof sheets for a PR.
- Guard: `lib/gown/fabric/shop-tile.test.ts`.

SPEC IMPACT: None (no product behaviour changes until the tile size is stored and the Fabric step is wired; both need the owner's word).
