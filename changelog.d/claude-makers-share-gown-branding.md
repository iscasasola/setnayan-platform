## 2026-12-02 · feat(makers): every maker's preview carries the gown's branding (corner mark + floor logo), from one shared piece

Owner, 1–2 Dec: *"gown maker has branding on the preview screen. with 1 on the lower left of the preview pane and a logo on the floor of the preview. we want this applied to all makers"* · *"including cake and shoe maker"*.

- **One shared piece.** `lib/maker-brand.ts` holds the rules (picture, caption, ink, opacity, the shop's floor switch, the painter). `app/_components/plan3d/kit/maker-brand.tsx` draws `MakerCornerMark`, `MakerFloorBrand` (r3f) and `useMakerFloorPicture` (for a plain three.js engine).
- **Gown: unchanged on screen.** `gown-brand.tsx` and `lib/gown/brand.ts` became thin wrappers with the gown's own sizes (0.42 m, 3 cm past the hem). The corner-mark CSS moved from `gown-view.module.css` and `gown-designer.module.css` into `maker-brand.module.css`. `gown-figure-3d.tsx` and `gown-designer.tsx` are not touched. Before/after shots are pixel-identical at 390 light/dark and 1280 dark.
- **Cake: new.** `CakeView` shows the corner mark. `cake-figure-3d.tsx` paints the floor print with the shared hook, and `lib/cake-3d/engine.ts` lays it on the floor in front of the board.
  - It faces the studio's opening view, sized by `lib/cake-3d/brand.ts`: 1.1 × the cake's reach, 16–32 cm.
  - The camera fit takes it in, so the cake sits a little smaller in the stage. The angle and the light are unchanged.
  - In dark mode the caption uses light ink. The design card's still carries no print.
- **Shoe:** not in the app (plan only, owner 28 Nov). The shared branding is applied to the prototype in the specs repo; see SPEC IMPACT.
- Guard: `lib/maker-brand.test.ts`.

SPEC IMPACT: Setnayan-specs adds `prototypes/shoe_maker_2026-11-28/shoe-maker.html`, the 28 Nov prototype brought in from the owner's Desktop copy. It carries the corner mark and floor print, and its opening view takes in the print. A new DECISION_LOG row says every maker uses the one shared piece, and the shoe build must use it too.
