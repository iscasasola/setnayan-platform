### Papic packs are Small · Medium · Large: no number in a product name

Owner, 9 Dec 2026: a product name stays true when a size, count or price changes, so no number goes in a name.

- **Catalogue:** migration `papic_packs_are_small_medium_large` renames, titles only, matched on each row's code AND the title it had (an admin's own rename is kept). Papic 150 → **Papic Small**, Papic 1000 → **Papic Medium**, Papic 3000 → **Papic Large**. Their bundles become "Papic Small · 10 + 1" etc.
- **Size beside the name, everywhere:** the one pack reader (`shopGiftPacksFrom`) names a Papic pack "Papic Small · 150 credits" (`papicPackName`, read from the pack's own credits). That covers the gift store and cart, offer maker, booking ask, card maker, reward ticket and reward names, the Setnayan gift, quotes and admin gifts. A title still named by its count is never doubled.
- **App:** the Apple Papic products are named Papic Small / Medium / Large and Gift · Papic Small / Medium / Large (ids unchanged). The restore list and App Store order titles show each pack's size (`iapProductLabel`).
- The gifts graph's worked example reads its pack's name from the catalogue instead of a typed "a Papic 1000".
- `build-sessions/APPLE-PRODUCTS-2026-11-22.md` lists the new display names for the owner to set in App Store Connect.
- Supplier plan labels were checked: Free · Verified · Plus · Pro · Ultra, no size in a name. Sizes stay their own line from `TIER_CAPS`.

SPEC IMPACT: owner 9 Dec 2026, "no number in a product name"; Papic pack names Small / Medium / Large (controller's pick). The corpus needs a DECISION_LOG row, and every corpus file naming "Papic 150 / 1000 / 3000" as a product name needs the new names (controller).
