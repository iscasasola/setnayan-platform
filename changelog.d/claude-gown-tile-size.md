### Gown Maker · a patterned cloth keeps the true size of its repeat tile

- Migration (approved by the owner 1 Dec 2026): `vendor_gown_fabrics.tile_cm`, nullable, 0.5 to 300 cm. No backfill: an old row stays without a size and its tile is not printed on the mannequin.
- Writers: the swatch-book scan now keeps the size it measures (`gownSwatchCm`) instead of dropping it at save; the stock panel asks "Size of the photo" (1 foot, 1 yard or Custom width) when a cloth is patterned. `sanitizeGownShopFabric` refuses a tile with no size.
- Readers: `readShopGownStock` and `readShopGownFabrics` return `tileCm`.
- Guards: `lib/gown-maker-stock.test.ts` (tile size), `lib/gown-swatch/scan.test.ts`. Ugat: a `tile_cm` claim on the gown-maker node.

SPEC IMPACT: None new. It implements the prototype's rule that a fabric photo is kept with its true size (`fabSize`: 1 ft, 1 yard, custom; scanned swatches are true-size tiles).
