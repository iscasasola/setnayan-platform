## 2026-12-01 · feat(gown-maker): the Carmina stage: Quality menu, shop branding, and the mannequin's finish

The approved Carmina prototype rounds for the Gown Maker's stage, built into the shipped maker (`GownDesigner`, `gown-figure-3d.tsx`). Drawings: specs `prototypes/gown_maker_2026-11-27/`: `_mannequin.html` (PR #20), `_detailA.html` on `carmina/gown-branding` (PR #21) and on `carmina/gown-quality` (PR #23).

- **Quality** (PR #23, owner: Sharp "Keep it, labelled"): a dropdown after the motion buttons. A tap opens the three choices and never steps through them.
  - Auto (the default) draws exactly as before.
  - Sharp draws the screen's ratio up to 2. It is labelled "slower on phones".
  - Battery saver draws 1 pixel a point.
  - The choice is kept per device (`gm-quality`, try/catch). Without storage it holds for the visit.
  - A Safari trackpad pinch (`gesturestart`) now ends the guided close-up, as a drag and a scroll already did.
  - `lib/gown/quality.ts`.
- **Shop branding** (PR #21, owner 1 Dec):
  - The corner mark is always on, bottom-left above the stage buttons: the shop's logo with "made with Setnayan", or the Setnayan line alone.
  - The floor print is one see-through plane in front of her hem: the shop's logo, or the Setnayan mark without one.
  - A new **Shop branding** switch, "Logo on the floor", in the shop's Gown Maker settings turns the floor print off. The corner mark stays.
  - The switch is kept as `floorLogo` in the shop's Gown Maker options (JSON), like the seam allowances. No migration.
  - `lib/gown/brand.ts`, `app/_components/plan3d/kit/gown-brand.tsx`.
- **The mannequin** (PR #20, rounds 1–3), on the stage only (`parseGownBody(…, { carmina: true })`). The older prototype fixtures keep the body they were captured on.
  - The hands and feet are cleaned once at load (Taubin relax plus a Phong split). Shading follows the shape (`smoothBodyN`).
  - The hand closes in every pose but the fitting stance, the hand on her hip included.
  - A **Skin** sheet: "Mannequin (neutral)" first, then an undertone and a depth (40 tones).
  - The skin tone is never sent with the order.
  - `lib/gown/body/carmina.ts`.
- **The stage shows the whole picture:**
  - The camera frames her head, the gown down to the hem, and the floor print in front of it at every screen size. It stands a little above her middle and looks slightly down (`lib/gown/stage-fit.ts`).
  - The stage's buttons sit in one row under the canvas, so they never cover the gown. On a phone the row slides sideways.
- **The stage's light and floor, as the v213 prototype:**
  - Studio's key light comes from the upper left, in front, with less flat fill, so the bodice and folds get shape and the satin shows its highlights (`lib/gown/scenes.ts`). The fabric numbers already matched v213.
  - A soft contact shade at her hem and a soft cast shade laid away from each scene's key light. They are two pictures painted once, with no shadow map and no extra light (`lib/gown/floor-shade.ts`, `gown-floor-shade.tsx`).
  - The studio wall is v213's soft mid-tone grey, lit in the middle and darker at the edges, and the floor fades into it.
- **The full-screen stage** (owner, 1 Dec):
  - On a phone the maker opens full screen: the stage fills the screen, its round buttons (Pose, Twirl, Turn, Quality, Skin, Light, Full screen; each a 44 px press) sit in one row in the lower third, and the step docks under them as a sheet that scrolls on its own.
  - On a wide screen the stage stays left and the step right; Full screen fills the window with both.
  - The step opens folded to a peek (its name and Next), so the stage takes about 80% of a phone's height; a tap or a swipe up on the handle opens the whole step, a swipe down folds it.
  - On a wide screen the stage buttons show their words beside the icons (Pose · Twirl · Turn · Quality · Skin · Light · Full screen), as in the prototype, with no ▾.
  - The Studio key light is one notch above v213 for brighter satin streaks; the fabric numbers stay v213's.
  - The same button leaves full screen and brings the page (and its Close) back.
  - A new **Light** button picks one of the six lighting scenes, as the prototype's Lighting button.
- **She opens with her arms down, close to her sides:** about 7–8° out on an A-line, a little wider over a ball skirt's hips. The arm check now keeps only the forearm and hand off the skirt below the waist; the old check counted the arm resting against her ribs and pushed both arms 20° out. The fitting stance is one tap away in Pose (`lib/gown/motion/poses.ts`).
- **The gate is unchanged:** the gown still opens through `readShopMakerOpen` / `canOpenMaker` (guard: `lib/gown/brand.test.ts`).
- **Not in this PR** (follow-up builds):
  - Carmina B1 fabric surfaces. Battery saver's cap on surface detail waits for their LOD levels.
  - Prototype v211–v213 and the detail A rounds.

SPEC IMPACT: None. It builds the approved Carmina rounds (owner decisions recorded in each report: CARMINA-MANNEQUIN-REPORT, CARMINA-BRANDING-REPORT, CARMINA-QUALITY-REPORT).
