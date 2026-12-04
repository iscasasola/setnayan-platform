## 2026-12-03 · feat(photo-mark): supplier photos carry the shop's logo centred and see-through, and a clean Setnayan credit lower right [migration]

Owner 2026-12-03, on a reference photo: *"a nice style for photo marking and transparent look of the supplier logo
with a clean logo and text mark of setnayan on the lower right"* · *"We already have a photo mark we will change the
template to this"*. Then picked: keep the QR, lower left · keep the address under SETNAYAN · every supplier photo + clip.
DECISION_LOG row "THE SUPPLIER PHOTO MARK IS THE GHOST AND THE CREDIT" (corpus). It supersedes the look of the
15 Nov bottom row. The QR rules of 15 and 16 Nov stand unchanged (every shop, `?via=photo`, no `src` tag).

- **The look** (`lib/photo-mark-geometry.ts`, one layout for both painters). Inside the centre square that every crop
  keeps, there is no plate, no pill and no full-width fade:
  - the shop's own logo sits in the centre at `GHOST_SHARE` of the square, see-through at `GHOST_OPACITY`, with a
    faint dark edge (verified shops with a logo only, as before);
  - lower right, the white Setnayan logo and SETNAYAN sit over `setnayan.com/{slug}`, right-aligned, on a soft
    glow;
  - lower left, the QR sits on its light tile, at `QR_SHARE` of the square (was 22%). It is still drawn only at
    3 px or more per module.
  - Under 180 px the mark is still the address only. A circle frame keeps the address only, plus the centred logo.
- **The logo becomes a white silhouette once, on the server.** `shopLogoMarkPng` was `logoCoinPng`. Its
  `ghostSilhouette` keys out a plain background, sampled at the edge. A logo with its own transparency keeps its
  shape. Both painters draw that one PNG.
- **Both painters:** `paintRow` in `lib/photo-mark-canvas.ts` (uploads, the Frame step preview, the clip burn-in) and
  `rowOverlaySvg` in `lib/photo-mark-server.ts` (the publish door, the mood-board library, the re-mark job).
- **Bug fixed on the server path:** opentype's `toPathData` writes `NaN` for some finite coordinates, and librsvg
  stops drawing a line there. At 2000×1125 the address came out as "setnayan.c". The server outline now uses the
  one safe writer, `pathData`, which moved from `lib/print-layout.ts` to `lib/glyph-path.ts` and is shared by both.
- **Migration** `20271376322130_supplier_photo_mark_ghost_kinds` only widens
  `supplier_photo_originals.mark_kind` to allow `'ghost'` and `'ghost-verified'`. Only those are desired now
  (`desiredMarkKind`), so every published photo in an older look reads as pending to the re-mark job. **Nothing is
  re-stamped until the owner runs** `scripts/remark-supplier-photos.ts --apply`.
- **Guards:** `the-supplier-photo-mark-is-in-the-bytes.test.ts` checks the places, that the centred logo is
  see-through in the bytes, the silhouette keying, the glow, the circle frame, and no NaN in the outline at any
  size (each one sabotaged once to prove it fails). The re-mark and publish tests now expect the ghost kinds.

SPEC IMPACT: DECISION_LOG row added: the supplier photo mark is the ghost and the credit, superseding the 15 Nov
bottom row's look. The QR rules are unchanged.
