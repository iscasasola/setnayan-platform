# Guest hair at Carmina level: the design

Fable, 3 Dec 2026. For the Opus builder. Design only: nothing under `apps/web/` was changed.

**Approved-drawing candidate:** `build-sessions/seat-hair/fable/hair_carmina_prototype.html`
(serve the repo root, e.g. `python3 -m http.server 8765`, then open
`/build-sessions/seat-hair/fable/hair_carmina_prototype.html`). It is a candidate until the owner says OK.

## 1 · What changes, in one paragraph

Today a close-up is about 400 small ribbons, each with its own normal and its own drawn strands, over a shell. Every
ribbon catches the light on its own, so the head reads as shingles (the "mop"). Carmina's look comes from a **modelled
form plus a texture set**, so the hair becomes that too:

1. **Sculpted sheets.** A cut is 2 to 6 large sheets. A sheet is a row of guide strands lofted into one surface, so the
   whole sheet has one comb direction and the highlight crosses it as one band.
2. **One hair set.** Two texture maps, near-white, tinted by the guest's hair colour. The strands, their depth, the
   shade between them and their shine all come from the set, not from maths in the shader.
3. **Real modelled detail.** The chignon is a coiled rope. A men's taper is its own close-lying sheet that thins to skin.
4. **One sculpt, two sizes.** The same recipe makes the close-up (3 layers) and the room's light version (1 layer).

## 2 · The hair set (the material library)

Made by `make_hair_textures.cjs` (it runs `makeHairSet` from the prototype in headless Chromium). Drawn strand by
strand on a canvas, seeded, so it is the same every run. **Nothing was downloaded and no reference photo was used.**

| File (in `textures/`) | Pixels | Size | Use |
|---|---|---|---|
| `hair_set_a_1024.webp`, `hair_set_b_1024.webp` | 512 × 2048 | 326 KB, 255 KB | phone, and the room on every device |
| `hair_set_a_2048.webp`, `hair_set_b_2048.webp` | 1024 × 4096 | 980 KB, 788 KB | desktop close-up |
| `hair_set_a_1024.png`, `hair_set_b_1024.png` | 512 × 2048 | lossless masters | source for KTX2 |

The "1024" set has the pixel count of a 1024 square and the "2048" set that of a 2048 square. They are tall strips on
purpose: a square atlas gave too few pixels along the strand, and the tips broke into blocks.

**Channels**

| Map | Red | Green | Blue |
|---|---|---|---|
| A (colour, cover, shade) | strand colour value, near-white | strand height, which is also the cover | baked shade between strands (AO) |
| B (detail, shine) | surface detail x | surface detail y | shine shift of each strand |

**Rows** (each a quarter of the height; a row tiles across and runs root at the top to tip at the bottom)

| Row | Name | Strands | Tips | Used by |
|---|---|---|---|---|
| 0 | sleek | 900, almost parallel | blunt, end between 0.955 and 0.995 | glass bob, buns, slick back |
| 1 | soft | 800, gentle wander, 9 loose clumps | feathered, 0.93 to 1.0 | waves, long hair, flows, the gentleman's top |
| 2 | textured | 720, 14 piecey clumps | choppy, 0.5 to 1.0 | crops, pixie, wolf cut, curly top |
| 3 | taper | 5,200 short hairs, even | none (the sheet's own fade thins it) | short sides and nape, buzz, fades |

- **Tip weighting.** Along a row, `VT(v) = v < 0.75 ? 0.6 v : 0.45 + 2.2 (v − 0.75)`. The last quarter of a strand gets
  55 % of the pixels, because that is where the detail is.
- **Scale.** One tile is 0.24 m of hair across (`TILE`). Taper sheets on row 3 use a quarter of that.
- **Sampler.** Repeat across, clamp along, mipmaps, anisotropy up to 8, no colour space (data), `flipY` off.

**Before launch, replace with real sets.** The drawn set proves the pipeline; a photographed or Substance set would
replace it file for file, same channels and rows:
- a hair-card colour and cover capture (groomed wefts photographed flat, cross-polarised) for rows 0 to 2;
- a Substance Designer "hair strands" graph for the detail and shade maps, baked from the same strands;
- a clipper-cut capture for row 3;
- one small studio softbox HDRI for the reflection (see §3, Unverified).
The owner allowed downloaded texture sets for 3D views (DECISION_LOG 2026-11-28). Any bought set needs its licence checked.

## 3 · The material recipe (numbers)

One `MeshPhysicalMaterial` per finish, patched in `onBeforeCompile`. `color` white, tint per instance (`instanceColor`).

| | glass | soft | groomed |
|---|---|---|---|
| Used by | sleek bun, glass bob, slick back | waves, long, flows | men's short cuts |
| `roughness` | 0.38 | 0.48 | 0.46 |
| First highlight: strength / power | 0.20 / 64 | 0.11 / 40 | 0.10 / 44 |
| Second highlight: strength / power | 0.14 / 12 | 0.13 / 10 | 0.12 / 10 |
| Surface detail strength | 0.10 | 0.16 | 0.16 |
| Shine shift spread | 0.05 | 0.09 | 0.08 |

- **Tint math.** `albedo = tint × mix(0.82, 1.06, A.r) × mix(0.80, 1.0, smoothstep(0, 0.3, v))`. The second factor is the
  deeper root. Tints tested: black `#15110F`, dark brown `#2A211C` (today's `SEAT_HAIR_DARK`), brown `#4F3424`, auburn
  `#6E3220`, blonde `#B08A56`, grey `#9A9792`. These are test colours for the drawing, not a new product list.
- **Two highlights along the strand** (Kajiya-Kay, per directional light, on the sheet's own tangent `hairT`):
  - first: white, tangent shifted **+0.07** toward the tip;
  - second: the hair's colour, `sqrt(tint) × (1.12, 0.98, 0.84) + (0.03, 0.02, 0.01)`, shifted **−0.16** toward the root;
  - both add the map's per-strand shift, `(B.b − 0.5) × spread`; both are multiplied by the shade.
- **Shade (AO).** `shade = mix(1, A.b, 0.6) × vertexShade × (front face ? 1 : 0.72)`.
  `vertexShade` = layer (0.84 under, 0.93 middle, 1.0 top) × root (0.8 rising to 1 over the first 14 %).
  Direct diffuse × `mix(0.55, 1, shade)`; ambient × shade.
- **`specularIntensity` is 0.** three's own highlight on per-strand normals made white sparkles ("grey hairs"). The two
  strand highlights replace it.
- **Cover.** `threshold = (under 0.05 · middle 0.36 · top 0.66) + edge × 0.62`; `alpha = smoothstep(threshold ∓ w, A.g)`.
  The under layer is forced solid until the tip zone (`+0.62` while `v < 0.74`), so no scalp ever shows through.
- **A taper is grain, not strands.** On taper sheets cover is `0.5 + (grain − 0.5) × 0.5 + A.g × 0.2`, with `grain` an
  object-space hash at 1,400 cells a metre and a wide edge (`w + 0.22`). The sheet's `edge` rises to 1.5 at the hairline.
- **Edges.** `alphaTest 0.5` plus `alphaToCoverage` with MSAA in the prototype. Where there is no MSAA, keep today's two
  passes ('solid' then 'soft') from `makeHairStripMaterial`.
- **Stage.** ACES, sRGB, pixel ratio up to 2, the existing key light plus a rim (0.55) and a fill (0.3), as
  `carminaTheme` sets day and evening.

## 4 · How the sheets are laid

All of this is in the prototype's `makeHead`, `sheet`, `loft`, `coil`, `wornDown`, `taper`, `hairlineFill`, `CUTS`.

- **The head.** `makeHead` measures the mannequin's own head by rays from the skull centre (72 × 37 directions) and the
  neck and torso round a standing axis. Hair is placed as "direction from the skull centre plus a lift off the scalp",
  so it can never sink into the head. Long hair is pushed out of the body the same way.
- **The hairline** is one table (`HL`), in U below the crown by angle round the head: 0.882 at the centre, the temple
  corner, the sideburn, over the ear, 2.7 at the nape.
- **A sheet** = `N` guide strands × `M` points. Each strand: control points on the head (a smooth curve through them),
  then an optional fall to a landing point (a bob's line, the back, the chest), then waves, then the body check.
- **Layers.** Close-up: 3 layers 1.2 mm apart (1.6 mm for waves), the gap growing toward the tip. The under layer uses
  every second strand. Room: 1 layer, a quarter of the strands, a third of the points.
- **Waves** are sculpted in step: every strand swings on the same phase by height, so the ridges run level across the
  sheet (amplitude 11 mm, wavelength 68 mm, ramping in over 7 cm).
- **φ by construction.** For a cut worn down, the crown lift is solved (4 passes) until hair top to chin over temple
  width is φ. No hand-typed lift.

**Budgets, measured in the prototype**

| Cut | Close-up triangles | Room triangles | Sculpt time | Silhouette | Hairline |
|---|---|---|---|---|---|
| Sleek low bun | 11,728 | 592 | 8 ms | 1.474 (worn flat, exempt as today) | 0.85 U |
| Glass bob | 11,960 | 432 | 24 ms | 1.611 | 0.88 U |
| Hollywood waves | 13,740 | 480 | 26 ms | 1.614 | 0.85 U |
| Side part | 5,648 | 292 | 34 ms | 1.618 | 0.87 U |
| Slick back | 6,528 | 296 | 4 ms | 1.615 | 0.86 U |
| Curtain flow | 9,960 | 448 | 22 ms | 1.618 | 0.87 U |

- Close-up limit stays **under 16,000** triangles a cut. Room target: **under 700** a guest (today's shells are about
  700 to 1,400 with their fringe and shapes).
- The room stays **one instanced draw per cut** (6 draws for 96 guests in the prototype).
- Times are from headless Chromium on a software renderer's host CPU. Not measured on a phone.

## 5 · Loading

- **The room** needs only the 1024 set (581 KB as WebP). Fetch it with the figures file, when the 3D room first opens.
- **The close-up** on desktop fetches the 2048 set (1.8 MB) **only when the look sheet opens**. Show a ring from 0 to
  100 % over the stage, as the prototype's `#ring` does. Until it lands, draw the 1024 set, so the guest never sees a
  bald or blank head.
- A failed fetch says so with Try again (`ReadFailed`); it never draws flat, untextured hair as if that were the look.
- Ship as WebP, or KTX2 if the room already has a transcoder. Cache as the figures file is cached.

## 6 · The look, cut by cut

Recipes: **U** = swept back into an up-do · **D** = worn down from a part · **T** = a top over a taper.
"Built" = sculpted in the prototype. The rest are specified here from the same pieces and are **not yet drawn**.

### Women (`SEAT_HAIRS.w`, and the girls' list `wc`)

| Name | Recipe | The look | Row · finish | Built |
|---|---|---|---|---|
| Low bun | U | Soft chignon at the nape, a little lift at the crown (5 mm), coil of 2.2 turns | 1 · soft | no (as Sleek low bun, softer) |
| Sleek low bun | U | Swept back from the whole hairline, flat to the head, polished coil at the nape | 0 · glass | **yes** |
| High bun | U | Same sweep, gathered at the golden point on the crown; coil of 1.8 turns, taller | 0 · glass | no |
| Ponytail | U + fall | Swept to the crown's back, one sheet falling to 5 U, ends turned under | 0 · glass | no |
| Long straight | D | Centre part, glass fall to 7 U down the back, blunt ends | 0 · glass | no (waves with amplitude 0) |
| Long layers | D | Centre part, to 7 U, face-framing front lock ending at 4.5 U, ends turned out | 1 · soft | no |
| Long waves | D | Deep side part, sculpted waves in step, heavy side forward over the shoulder, to 7 U | 1 · soft | **yes** ("Hollywood waves") |
| Wolf cut | D | Centre part, crown layers ending at 2 U over a 3.3 U length, lifted crown | 2 · soft | no |
| Bob | D | Centre part, glass fall to 3.3 U, a small bell, ends turned under | 0 · glass | **yes** ("Glass bob") |
| Braided crown | U + braid | Sleek sweep; the braid is a modelled rope round the crown (the `coil` piece, opened into a ring) | 0 · glass | no |
| Pixie | T | Side part, soft top swept across (60 mm), short tapered sides and nape | 2 · groomed | no |
| Half-up | D + U | Long fall as Long straight; the top third swept back to a small coil at the crown | 0 · glass | no |
| Pigtails (girls) | U ×2 | Centre part, swept to two low ties, two short falls | 1 · soft | no |

### Men (`SEAT_HAIRS.m`, and the boys' list `mc`)

| Name | Recipe | The look | Row · finish | Built |
|---|---|---|---|---|
| Short crop | T | Top combed forward and flat (lift 6 mm), taper to skin at the nape | 2 · groomed | no |
| Textured crop | T | As Short crop, piecey top, lift 10 mm; its fringe is the bangs pick | 2 · groomed | no |
| Side part | T | Part 36 mm off centre; long side across and back, lifted at the front; short side straight down; taper | 1 · groomed | **yes** |
| Undercut fade | T | Slick back top; the taper starts higher (ridge line) and fades harder | 0 · glass | no |
| Slick back | T | From the front hairline up and back over the crown, 15 mm of lift at the front, sides combed back | 0 · glass | **yes** |
| Buzz | taper only | One taper sheet over the whole scalp, 1.5 mm lift, light fade at the edge | 3 · groomed | no |
| Curly top | T | Taper; top as short sheets with a tight wave (4 mm, 2 turns) | 2 · soft | no |
| Waves | T | Taper; top combed forward with a low wave (3 mm) | 1 · soft | no |
| Man bun | U | Sleek sweep to a small coil high on the back of the crown; tapered nape | 0 · glass | no |
| Curtain flow | D + fringe | Centre part; the front lifts 17 mm and falls to the cheekbone at the temples; sides to mid-ear; soft nape | 1 · soft | **yes** |
| Layered curtains | D + fringe | As Curtain flow, longer (sides to 2.9 U), second shorter layer over the ears | 1 · soft | no |
| French crop | T | Short blunt fringe to 1.0 U, flat top, hard fade | 2 · groomed | no |
| Soft lifted fringe | T | Top swept up and back from the hairline, 8 mm lift at the front, taper | 1 · groomed | no |

**Bangs picks** (`SEAT_BANGS`): one extra front sheet from the part to the fringe line, using the lines the shells
already hold. Curtain bangs end at 1.12 U in the centre and 2.0 U at the temple; blunt at 1.5 U; the men's textured
fringe at 1.3 U. A cut in `SEAT_HAIR_OWN_FRINGE` never takes a second fringe.

## 7 · What must stay true

1. **φ silhouette.** Hair top to chin over temple width is φ within 3 % for every cut worn down. The sleek cuts worn
   flat and the tops over a fade stay exempt, as in `hair.test.ts`.
2. **Hairline 0.882 U** below the crown at the centre (the forehead shown is U/φ), within today's tolerances.
3. **Lengths on thirds lines.** Bob at the chin (3.3 to 3.5 U), long at 7 U, fringes on their lines.
4. **Face clear.** Nothing over the face inside the temples below the fringe line (or the hairline with no fringe).
   The prototype counts this: 0 points for all six cuts.
5. **Nothing below the nape.** Short cuts end at the hairline table's nape (2.7 U).
6. **One fringe, never two.**
7. **Same hair for every guest with the cut** (seeded, no randomness at run time).
8. **Honest without the head's proportion:** no sculpt, never a guess.
9. **No prices and no price words anywhere** in the hair, the look sheet or its captions. Words follow `docs/brand.md`.

## 8 · The delta against today's code

| File | Extend | Retire |
|---|---|---|
| `lib/seat-plan-carmina/hair-cards.ts` | Keep `lookHairStrips` (name, cache per figure + cut + fringe, `ready`/`grow`, `frame`, `colour`) and `hairStripMeshes`. Replace what `grow` returns: the sculpted sheets (attributes `position · normal · hairUV · hairT · hairP`, where `hairP` = layer, edge, shade, v). `HAIR_STRIP_GUIDES` becomes the recipe table (§6): part offset, lengths in U, lifts, row, finish. Keep the two-pass 'solid' / 'soft' option for screens without MSAA. | `growHairStrips` (random roots, per-strip ribbons, the grid-counted `hairOcc`), the per-strip strand drawing in `makeHairStripMaterial`, `hairSeed`, `hairOcc`. |
| `lib/seat-plan-carmina/materials.ts` | Add the hair set loader and one material per finish (§3). `stubble` can stay for a fallback. | `hair` (the 16-lock procedural shader) and `hairBase` once the room draws the light sheets. `CARMINA_COLOUR.hairSheen` goes with them. |
| `lib/seat-plan-carmina/figs.ts` | `HAIR_STYLES` maps each name to its recipe's room mesh. `buildCarminaCrowd` picks the finish material by cut. | The `ball`, `drape`, `torus`, `pony` shapes for hair, and the `HCAP` fringe caps, once every cut is sculpted. |
| Bake (`specs prototypes/carmina_seat_plan_3d_2026-12-02/bake/outfits.mjs`) | Bake the room meshes from the same recipes into `hairCap` (add `uv`, `hairT`, `hairP`), and store the scalp map (72 × 37 radii, about 2.7 KB a figure) in `prop` so the browser does not re-measure. | `bakeHairCap` and its `t` tips once nothing reads them. |
| `hair.test.ts`, `hair-cards.test.ts` | Same rules, measured on the new meshes: φ, hairline, thirds, face clear, one fringe, budgets (close-up under 16,000; room under 700), finite values, same every time. Add: the under layer covers the scalp; every `SEAT_HAIRS` name has a recipe. | The strip-shadow test (rule 4) and "strands end at the bun" in their current form. |
| `public/seat-plan/` | Add the four WebP maps. | — |

Do it cut by cut: a cut moves to sheets when its recipe is sculpted and its guards pass. Until then it keeps today's
shell and strips. No new migration, no new table, no new page.

## 9 · Files in this folder

| File | What |
|---|---|
| `hair_carmina_prototype.html` | The drawing candidate: 6 cuts, 6 colours, Carmina / Today / side by side, close-up / the room, day / evening |
| `make_hair_textures.cjs` | Writes the hair set |
| `textures/` | The hair set (see §2) |
| `vendor/` | three.js 0.184.0 (the product's version) and `RoomEnvironment.js`, copied from `apps/web/node_modules` |
| `before_after_closeup_strips_vs_carmina.jpg` | Today's close-up strips (existing shots) beside the new close-up, six cuts |
| `before_after_room_shell_vs_carmina_six_cuts.jpg` | Today's room shell beside the new hair, drawn live in the same stage |
| `shot_desktop_day_six_cuts_carmina.jpg`, `shot_desktop_evening_six_cuts_carmina.jpg` | All six cuts, front · three-quarters · back |
| `shot_colours_one_set_six_tints.jpg` | One set, six colours, two cuts |
| `shot_desktop_day_glass_bob.jpg`, `shot_desktop_evening_sleek_low_bun.jpg` | Desktop page, day and evening |
| `shot_phone375_*.jpg` | 375 px wide: day, evening, side by side, the room |
| `shot_desktop_day_room_today_vs_carmina.jpg`, `shot_desktop_evening_room_carmina.jpg` | The room, 96 guests |

## 10 · Not verified, and known weak points

- **Not seen on a real phone or a real GPU.** Every shot is headless Chromium on a software renderer. Frame rate,
  memory and how MSAA and anisotropic filtering look on a phone are unknown.
- **Only 6 of the 26 names are sculpted.** The other rows in §6 are specifications, not drawings.
- **"Today" in the prototype is the room shell only** (the shipped caps with a copy of the shipped `hair` shader). Today's
  close-up strips are shown from the existing screenshots, not re-rendered live.
- **No real studio reflection on the hair.** The stage uses three's `RoomEnvironment`; the hair's shine is the two strand
  highlights from the three lights. A photographed softbox HDRI is still to come.
- **Blonde and grey are the weakest tints.** The loose top strands read as pale dashes on light hair, and grey runs
  bright. The layer contrast and the second highlight need a per-lightness trim.
- **Wave ends** still break into a few separate tails at the tips. The soft row's clumping needs another pass.
- **The men's taper** is a grain fade. A few stray bright points show at the nape in the room's light version.
- **Short cuts end at 2.7 U at the nape**, lower than today's shells (about 2.0 to 2.2 U). The nape guard needs the
  owner's or the builder's eye against the real hairline of the mannequin.
- **The room in the prototype has no chairs or tables**, and all women and all men wear one outfit each. It shows the
  hair's cost and read at distance, not the room.
- **The drawn texture set is a stand-in** for a photographed or Substance set (§2).
- The guards in §7 were measured by the prototype's own `measure()`, not by the repo's tests. No repo test was run.
