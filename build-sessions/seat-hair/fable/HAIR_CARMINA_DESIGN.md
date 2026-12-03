# Guest hair at Carmina level: the design

Fable, 3 Dec 2026, round 2 (the owner approved the direction: "fix the weak spots and draw the other cuts").
For the Opus builder. Design only: nothing under `apps/web/` was changed. What changed in round 2 is in §0.

**Approved-drawing candidate:** `build-sessions/seat-hair/fable/hair_carmina_prototype.html`
(serve the repo root, e.g. `python3 -m http.server 8765`, then open
`/build-sessions/seat-hair/fable/hair_carmina_prototype.html`). It is a candidate until the owner says OK.

## 0 · What changed in round 2

| Weak spot in round 1 | What was done | Where |
|---|---|---|
| The men's taper read as speckled dust, with stray points in the room | The fade is no longer cut out of strands. It is its own **blended** sheet: density falls smoothly from full to nothing, with only the set's fine grain inside it. No highlight on it. Its light version keeps half its strands (not a quarter) and rides 1.4 mm higher, so it never dips into the scalp | `taper`, `fadeMaterial` |
| Wave ends broke into separate tails | The soft row's tips were redrawn to end together (0.95 to 0.995). The under layer stays solid to the last tenth. The last 15 % of every strand turns under in one curl (2.3 rad) | `HAIR_ROWS`, `LONG_CURL`, `sheet` (`f.curl`) |
| The men's front hairline was a hard straight line | Three things: a shaped hairline table for men (a slight peak, a soft temple recession); the under layer now thins to wisps at a hairline (it was forced solid there, which made the hard rim); and a blended **root shade** under the first strands | `makeHead` (`HL`), the cover line in `hairMaterial`, `rootShade`, `hairlineRoots` |
| Blonde and grey showed pale dashes; grey ran bright | The dashes were **not** the tint. They were alpha-to-coverage letting the background through between stacked layers. It is now off (plain alpha test). On top of that, pale tints get softer strand shading and a quieter highlight (`hPale`) | `hairMaterial` |
| Short cuts ended at 2.7 U at the nape | Measured on the mannequin: the skull turns into the neck between 2.2 and 2.4 U (back profile and head width both change there). The hairline table's nape is now **2.36 U** (2.08 U behind the ear, 2.3 U at 140°). The fade is fully gone by that line; solid hair stops well above it | `makeHead` (`HL`) |
| No studio reflection | A small softbox studio made in code (a soft panel overhead and to the front, a side strip, a back strip, a warm floor) is the scene's environment. The hair reads it off the smooth sheet, bent round the fibre, and takes only what is brighter than the room, so it adds sheen and never greys the hair | `studioEnvironment`, the last block of `hairMaterial` |
| Debug switches `L=` and `ks=` | Removed | — |
| Only 6 of 26 names drawn | **All 26 are drawn**, plus the four bangs picks, at adult and child size | `CUTS`, `bangs`, `SETS` |

Renames: "Glass bob" is now **Bob** and "Hollywood waves" is **Long waves**, so every name is a `SEAT_HAIRS` name.

## 1 · What changes, in one paragraph

Today a close-up is about 400 small ribbons, each with its own normal and its own drawn strands, over a shell. Every
ribbon catches the light on its own, so the head reads as shingles (the "mop"). Carmina's look comes from a **modelled
form plus a texture set**, so the hair becomes that too:

1. **Sculpted sheets.** A cut is 2 to 6 large sheets. A sheet is a row of guide strands lofted into one surface, so the
   whole sheet has one comb direction and the highlight crosses it as one band.
2. **One hair set.** Two texture maps, near-white, tinted by the guest's hair colour. The strands, their depth, the
   shade between them and their shine all come from the set, not from maths in the shader.
3. **Real modelled detail.** A bun is a coiled rope, a ponytail and a pigtail are ropes, a braid is a plaited rope. A
   barber's fade is its own blended sheet that thins to skin.
4. **One sculpt, two sizes.** The same recipe makes the close-up (3 layers) and the room's light version (1 layer).

## 2 · The hair set (the material library)

Made by `make_hair_textures.cjs` (it runs `makeHairSet` from the prototype in headless Chromium). Drawn strand by
strand on a canvas, seeded, so it is the same every run. **Nothing was downloaded and no reference photo was used.**

| File (in `textures/`) | Pixels | Size | Use |
|---|---|---|---|
| `hair_set_a_1024.webp`, `hair_set_b_1024.webp` | 512 × 2048 | 326 KB, 255 KB | phone, and the room on every device |
| `hair_set_a_2048.webp`, `hair_set_b_2048.webp` | 1024 × 4096 | 982 KB, 789 KB | desktop close-up |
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
| 1 | soft | 800, gentle wander, 9 loose clumps | together, 0.95 to 0.995 (round 2) | waves, long hair, flows, men's groomed tops, soft buns |
| 2 | textured | 720, 14 piecey clumps | choppy, 0.5 to 1.0 | textured crop, curly top, the wolf cut's crown tier, layered curtains' top tier, the textured fringe |
| 3 | taper | 5,200 short hairs, even | none | the fine grain inside a fade, a buzz, a root shade (read by the blended material) |

- **Tip weighting.** Along a row, `VT(v) = v < 0.75 ? 0.6 v : 0.45 + 2.2 (v − 0.75)`. The last quarter of a strand gets
  55 % of the pixels, because that is where the detail is.
- **Scale.** One tile is 0.24 m of hair across (`TILE`). Fade sheets on row 3 use a third of that.
- **Sampler.** Repeat across, clamp along, mipmaps, anisotropy up to 8, no colour space (data), `flipY` off.

**Before launch, replace with real sets.** The drawn set proves the pipeline; a photographed or Substance set would
replace it file for file, same channels and rows:
- a hair-card colour and cover capture (groomed wefts photographed flat, cross-polarised) for rows 0 to 2;
- a Substance Designer "hair strands" graph for the detail and shade maps, baked from the same strands;
- a clipper-cut capture for row 3;
- one small studio softbox HDRI could replace the code-made studio (§3).
The owner allowed downloaded texture sets for 3D views (DECISION_LOG 2026-11-28). Any bought set needs its licence checked.

## 3 · The material recipe (numbers)

Two materials. **Hair**: one `MeshPhysicalMaterial` per finish, patched in `onBeforeCompile`, alpha-tested.
**Fade**: one blended material for every fade, buzz and root shade. `color` white, tint per instance (`instanceColor`).

| | glass | soft | groomed | matte |
|---|---|---|---|---|
| Used by | sleek and high buns, ponytail, bob, long straight, slick back | waves, layers, flows, soft buns, pixie | short crop, side part, undercut, man bun, French crop | textured crop, curly top |
| `roughness` | 0.38 | 0.48 | 0.46 | 0.60 |
| First highlight: strength / power | 0.20 / 64 | 0.11 / 40 | 0.10 / 44 | 0.04 / 30 |
| Second highlight: strength / power | 0.14 / 12 | 0.13 / 10 | 0.12 / 10 | 0.09 / 8 |
| Surface detail strength | 0.10 | 0.16 | 0.16 | 0.18 |
| Shine shift spread | 0.05 | 0.09 | 0.08 | 0.10 |
| `envMapIntensity` (ambient) | 0.20 | 0.16 | 0.16 | 0.16 |
| Studio reflection (`refl`) | 0.016 | 0.009 | 0.009 | 0.003 |

- **Tint math.** `pale = smoothstep(0.04, 0.26, luminance(tint))`.
  `albedo = tint × mix(mix(0.82, 0.90, pale), mix(1.06, 1.00, pale), A.r) × mix(0.80, 1.0, smoothstep(0, 0.3, v))`.
  Tints tested: black `#15110F`, dark brown `#2A211C` (today's `SEAT_HAIR_DARK`), brown `#4F3424`, auburn `#6E3220`,
  blonde `#B08A56`, grey `#9A9792`. These are test colours for the drawing, not a new product list.
- **Two highlights along the strand** (Kajiya-Kay, per directional light, on the sheet's own tangent `hairT`):
  - first: white, tangent shifted **+0.07** toward the tip, plus half the map's per-strand shift;
  - second: the hair's colour, `sqrt(tint) × (1.12, 0.98, 0.84) + (0.03, 0.02, 0.01)`, shifted **−0.16** toward the root;
  - both × shade × `mix(1, 0.42, pale)` (the quieter highlight on blonde and grey).
- **Shade (AO).** `shade = mix(1, A.b, 0.6) × vertexShade × (front face ? 1 : 0.72)`, then
  `shade = mix(shade, 0.55 + 0.45 × shade, pale × 0.75)`.
  `vertexShade` = layer (0.84 under, 0.93 middle, 1.0 top) × root (0.8 rising to 1 over the first 14 %).
  Direct diffuse × `mix(0.55, 1, shade)`; ambient × shade.
- **`specularIntensity` is 0.** three's own highlight on per-strand normals made white sparkles. The two strand
  highlights and the studio reflection replace it.
- **Studio reflection.** `N' = normalize(0.55 × sheetNormal + 0.45 × normalize(V − T (V·T)))` (the sheet's smooth normal,
  before the strand detail, bent toward the fibre's own facing side).
  `add = max(envRadiance(V, N', roughness 0.5) − 0.5, 0) × refl × mix(1, 0.42, pale) × shade × mix(0.75, 1, A.r)`.
  The `− 0.5` keeps only the softboxes, so the room's own grey never lands on the hair.
  The studio (`studioEnvironment`): a neutral room (0.30), a warm floor (0.30), a 5.5 × 3.6 m panel at 4.2 overhead and
  forward, a 1.4 × 4.2 m strip at 2.6 to the key side, a 2.2 × 3 m strip at 1.5 behind. Blurred with PMREM (sigma 0.035).
  In the product the room already has an environment; use the room's own if it holds a bright soft source, else this one.
- **Cover.** `threshold = (under 0.05 · middle 0.36 · top 0.66) + edge × 0.62`; `alpha = smoothstep(threshold ∓ w, cover)`.
  `cover = A.g`, plus on the under layer `0.62 × (1 − smoothstep(0.88, 0.95, v)) × (1 − edge)`:
  solid down the strand's body, real tips in the last tenth, and **wisps at a hairline** (`edge` = 1 at the root of a
  sheet that starts on the hairline, falling to 0 over `eRoot`).
- **Edges: plain `alphaTest 0.5`, no alpha-to-coverage.** With alpha-to-coverage on, the background showed through as
  pale dashes wherever the three layers stacked (seen in the software renderer; not checked on a real GPU). The under
  layer alone is already the polished surface; the two upper layers only add loose strands.
- **The fade** (`fadeMaterial`): `transparent`, `depthWrite` off, `roughness 0.82`, no highlight, drawn after the hair.
  `alpha = clamp(density × (0.88 + 0.26 × A.g), 0, 1)`; `colour = tint × mix(0.86, 1, A.r) × shade`. `density` is a
  vertex value the sheet sets (below).
- **Stage.** ACES, sRGB, pixel ratio up to 2, the existing key light plus a rim (0.55) and a fill (0.3), as
  `carminaTheme` sets day and evening.

## 4 · How the sheets are laid

All of this is in the prototype: `makeHead`, `sheet`, `loft`, `coil`, `tube`, `hang`, and the cut pieces `wornDown`,
`swept`, `backComb`, `crownComb`, `taper`, `rootShade`, `hairlineRoots`, `bangs`, then the table `CUTS`.

- **The head.** `makeHead` measures the mannequin's own head by rays from the skull centre (72 × 37 directions) and the
  neck and torso round a standing axis. Hair is placed as "direction from the skull centre plus a lift off the scalp".
  Round 2: above the ears each direction takes the farthest of its neighbours before smoothing, because the mannequin is
  faceted and a thin fade dipped into it.
- **The hairline** is one table per figure (`HL`), in U below the crown by angle round the head, smoothed over ±7°:
  - women: 0.882 at the centre, 0.875 at 18° (a rounded front), 0.92 at 35°, 1.15 at the temple corner (52°);
  - men: 0.90 at the centre (a slight peak), 0.875 at 9°, 0.815 at 22° and 0.80 at 33° (the soft temple recession),
    0.90 at 43°, 1.15 at 52°;
  - both: 1.7 at 66°, 2.05 at the sideburn (76°), 1.92 over the ear, 1.85 behind it, 2.08 at 116°, 2.3 at 140°,
    **2.36 at the nape**.
- **A sheet** = `N` guide strands × `M` points. Each strand: control points on the head (a smooth curve through them),
  then an optional fall to a landing point, then waves, then the end curl, then the body check.
- **Layers.** Close-up: 3 layers 1.2 mm apart (1.6 mm for long hair), the gap growing toward the tip. The under layer
  uses every second strand. Room: 1 layer, a quarter of the strands, a third of the points, 2.2 mm higher.
- **The pieces**

  | Piece | What it is | Used by |
  |---|---|---|
  | `wornDown` | Rooted on a part line over the top; one sheet a side falling to a length (bob line, the back, or a tie) | Bob, the long cuts, Wolf cut, Waves, the curtains, Pigtails |
  | `swept` | Rooted on the whole hairline (±112°) and drawn to one gather point, the nape combed up to it; root shade under it | the buns, Ponytail, Braided crown, Man bun |
  | `backComb` | Rooted on the front hairline (±60°), up and back over the crown, with a lean to one side | Slick back, Undercut fade, Short crop, Soft lifted fringe |
  | `crownComb` | Grows out from the crown's whorl in every direction; the side edge thins onto the fade | Pixie, Textured crop, Curly top, French crop, the sides of Short crop and Soft lifted fringe |
  | `taper` | The blended fade: a closed band from under the top down to the hairline. `density = max × (1 − smoothstep(f0, 1, v))^pw` | every short men's cut, Pixie, the curtains' nape |
  | `rootShade` | A blended band 0.035 U below to about 0.4 U above the hairline, density 0 rising to 0.8 | every cut with a visible hairline |
  | `hairlineRoots` | Short hair growing up from the hairline, thinning to wisps over its first 45 % | crops, Side part, Waves, the curtains |
  | `coil` | One rope coiled on itself | every bun, the Half-up knot |
  | `tube` (+ `hang`) | A rope along a hanging line that never enters the body; with `braid` it swings and swells like a plait | Ponytail and its band, Pigtails, the Braided crown's plait |
  | `bangs` | One more front sheet (two for curtain) | the bangs picks |

- **Waves** are sculpted in step: every strand swings on the same phase by height (amplitude 11 mm, wavelength 68 mm).
- **The end curl** (`LONG_CURL`): the last 15 % of each long strand turns under through 2.3 rad, all strands together;
  the landing point is moved 20 mm off the body to leave it room. Long straight uses a small bevel (7 %, 0.9 rad).
- **φ by construction.** For a cut worn down, the crown lift is solved (7 passes) until hair top to chin over temple
  width is φ. Only hair on the head counts: a bun, a tail, a plait and a root shade are marked out (`HairBuf.k`).
- **Children** are the same sculpt on the same figure at 0.68 (`CHILD`, as `figs.ts`), so every ratio holds.

**Budgets, measured in the prototype** (`window.__measure()`)

| Cut | Close-up triangles | Room triangles | Sculpt time | Silhouette, close-up | Silhouette, room | Hairline (lowest hair at the centre front) | Lowest hair | Points over the face |
|---|---|---|---|---|---|---|---|---|
| Low bun | 12,080 | 724 | 41 ms | 1.616 | 1.612 | 0.85 U | 2.43 U | 0 |
| Sleek low bun | 12,080 | 724 | 5 ms | 1.458 (worn flat, exempt) | exempt | 0.85 U | 2.43 U | 0 |
| High bun | 12,848 | 740 | 35 ms | 1.616 | 1.614 | 0.85 U | 2.36 U | 0 |
| Ponytail | 11,880 | 644 | 25 ms | 1.615 | 1.603 | 0.85 U | 2.36 U | 0 |
| Long straight | 12,320 | 396 | 35 ms | 1.610 | 1.614 | 0.89 U | 6.88 U | 0 |
| Long layers | 14,312 | 576 | 51 ms | 1.601 | 1.604 | 0.89 U | 6.46 U | 0 |
| Long waves | 13,740 | 480 | 45 ms | 1.616 | 1.618 | 0.87 U | 6.64 U | 0 |
| Wolf cut | 13,152 | 576 | 56 ms | 1.581 | 1.550 | 0.88 U | 4.15 U | 0 |
| Bob | 11,960 | 432 | 56 ms | 1.613 | 1.608 | 0.88 U | 3.32 U | 0 |
| Braided crown | 11,840 | 786 | 30 ms | 1.615 | 1.618 | 0.85 U | 2.36 U | 0 |
| Pixie | 7,756 | 598 | 120 ms | 1.611 | 1.609 | 0.94 U | 2.37 U | 0 |
| Half-up | 13,360 | 780 | 36 ms | 1.609 | 1.617 | 0.89 U | 6.45 U | 0 |
| Pigtails | 11,112 | 540 | 25 ms | 1.610 | 1.616 | 0.88 U | 2.47 U | 0 |
| Short crop | 6,520 | 640 | 62 ms | 1.618 | 1.618 | 0.86 U | 2.37 U | 0 |
| Textured crop | 9,100 | 764 | 193 ms | 1.618 | 1.618 | 0.90 U | 2.37 U | 0 |
| Side part | 5,820 | 628 | 20 ms | 1.618 | 1.618 | 0.87 U | 2.37 U | 0 |
| Undercut fade | 6,160 | 568 | 3 ms | 1.681 (worn flat, exempt) | exempt | 0.86 U | 2.37 U | 0 |
| Slick back | 6,160 | 568 | 3 ms | 1.578 (worn flat, exempt) | exempt | 0.86 U | 2.37 U | 0 |
| Buzz | 2,304 | 576 | 1 ms | 1.601 (worn flat, exempt) | exempt | 0.88 U | 2.37 U | 0 |
| Curly top | 11,140 | 758 | 176 ms | 1.618 | 1.618 | 0.88 U | 2.37 U | 0 |
| Waves | 10,476 | 716 | 28 ms | 1.616 | 1.618 | 0.87 U | 2.37 U | 0 |
| Man bun | 11,584 | 696 | 26 ms | 1.618 | 1.618 | 0.86 U | 2.36 U | 0 |
| Curtain flow | 9,596 | 672 | 30 ms | 1.618 | 1.618 | 0.87 U | 2.37 U | 0 |
| Layered curtains | 10,428 | 772 | 35 ms | 1.618 | 1.616 | 0.87 U | 2.37 U | 0 |
| French crop | 6,880 | 460 | 17 ms | 1.588 (worn flat, exempt) | exempt | 1.08 U | 2.37 U | 0 |
| Soft lifted fringe | 7,256 | 608 | 51 ms | 1.618 | 1.618 | 0.86 U | 2.37 U | 0 |
| Long straight + Curtain bangs | 14,280 | 476 | 31 ms | 1.610 | 1.614 | 0.89 U | 6.88 U | 0 |
| Bob + Blunt bangs | 13,880 | 496 | 33 ms | 1.613 | 1.608 | 1.50 U | 3.32 U | 0 |
| Short crop + Textured fringe | 8,440 | 704 | 56 ms | 1.618 | 1.618 | 1.31 U | 2.37 U | 0 |
| Short crop + Curtain fringe | 8,480 | 720 | 55 ms | 1.618 | 1.618 | 0.86 U | 2.37 U | 0 |

- Close-up limit stays **under 16,000** triangles a cut: the largest is Long layers at 14,312; with bangs, Long straight at 14,280.
- **The room, 96 guests, all 25 adult cuts: 61,174 hair triangles, 637 a guest on average, 45 draws** (one per cut, plus
  one per cut that has a fade). Today's shells are about 700 to 1,400 a guest.
- Times are from headless Chromium on a software renderer's host CPU. Not measured on a phone.
- "Hairline" is the lowest hair at the centre front. For a swept or back-combed cut it reads 0.85 to 0.87 U because the
  first strands start 0.02 U above the table's line and the table is smoothed; French crop and the bangs picks read
  their fringe line.

## 5 · Loading

- **The room** needs only the 1024 set (581 KB as WebP; 595 KB as regenerated in round 2). Fetch it with the figures file, when the 3D room first opens.
- **The close-up** on desktop fetches the 2048 set (1.8 MB) **only when the look sheet opens**. Show a ring from 0 to
  100 % over the stage, as the prototype's `#ring` does. Until it lands, draw the 1024 set, so the guest never sees a
  bald or blank head.
- A failed fetch says so with Try again (`ReadFailed`); it never draws flat, untextured hair as if that were the look.
- Ship as WebP, or KTX2 if the room already has a transcoder. Cache as the figures file is cached.

## 6 · The look, cut by cut

Every name is drawn. Sheets: `sheet_women_…jpg`, `sheet_men_…jpg`, `sheet_children_…jpg`, `sheet_bangs_picks.jpg`.
Lengths are in U below the crown. "φ" = the crown lift is solved; "flat" = worn flat, exempt as in `hair.test.ts`.

### Women (`SEAT_HAIRS.w`, and the girls' list `wc`)

| Name | Pieces | The look | Row · finish | Silhouette |
|---|---|---|---|---|
| Low bun | `swept` + `coil` | Soft sweep with lift at the crown; a full chignon at 2.3 U, 1.9 turns, 41 mm | 1 · soft | φ |
| Sleek low bun | `swept` + `coil` | Flat to the head from the whole hairline; a tight polished coil at 2.3 U, 2.2 turns | 0 · glass | flat |
| High bun | `swept` + `coil` | Everything drawn up to the crown (15° behind the top); a tall coil, 46 mm | 0 · glass | φ |
| Ponytail | `swept` + `tube` + band | Swept to 60° behind the top; one rope falling to 5.3 U, tapering; a thin band at the tie | 0 · glass | φ |
| Long straight | `wornDown` | Centre part, glass fall behind the shoulders to 6.9 U, ends bevelled under | 0 · glass | φ |
| Long layers | `wornDown` × 2 | Centre part, to 6.8 U; a second sheet over it ending 4.2 to 4.9 U with a full curl under | 1 · soft | φ |
| Long waves | `wornDown` | Deep side part (30 mm), waves in step, the heavy side forward over the shoulder, to 7 U, ends rolled under | 1 · soft | φ |
| Wolf cut | `wornDown` × 3 | Three tiers, each shorter and fuller: 4.15 U, 3.2 U, 2.35 U; ends flick out | 1, 1, 2 · soft | φ |
| Bob | `wornDown` | Centre part, glass fall to 3.3 U, a small bell, ends turned under | 0 · glass | φ |
| Braided crown | `swept` + `tube` (braid) | Soft sweep tucked low at the back; one plait round the head like a band, 40° at the front to 58° at the back | 1 · soft | φ |
| Pixie | `crownComb` + `taper` | Grown from the crown, the front swept 34° to one side, sides to the ear, a soft nape fade | 1 · soft | φ |
| Half-up | `wornDown` + sweep + `coil` | Long fall to 6.8 U; the top drawn back off the face to a small knot 48° behind the top | 1 · soft | φ |
| Pigtails (girls) | `wornDown` to two ties + `tube` × 2 | Centre part from forehead to nape; each side combed to a tie behind the ear at 2.2 U; two tails to 4.7 U | 1 · soft | φ |

### Men (`SEAT_HAIRS.m`, and the boys' list `mc`)

| Name | Pieces | The look | Row · finish | Silhouette |
|---|---|---|---|---|
| Short crop | `backComb` + `crownComb` + `taper` | Short, brushed up off the forehead and 18° to one side; a mid fade | 1 · groomed | φ |
| Textured crop | `crownComb` × 2 + `taper` | Forward and piecey, a second lifted tier, small bumps (3 mm); a higher fade; matt | 2 · matte | φ |
| Side part | two sheets from a part + `taper` | Part 36 mm off centre; the long side across and back, lifted at the front; the short side straight down | 1 · groomed | φ |
| Undercut fade | `backComb` + `taper` | A skin fade that is nearly gone by half way down; a long top lying back with a clean step at its edge | 1 · groomed | flat |
| Slick back | `backComb` + `taper` | From the front hairline up and back, 15 mm of lift at the front, polished | 0 · glass | flat |
| Buzz | `taper` only | Stubble: one even grain over the whole scalp at 80 % density, thinning at the hairline and down the sides | 3 · fade | flat |
| Curly top | `crownComb` + `taper` | A full top with curl bumps (7.5 mm), a high fade; matt | 2 · matte | φ |
| Waves | `wornDown` + `taper` | Medium hair off a low side part, set in level ripples (3.2 mm), sides to 1.75 to 2.15 U | 1 · soft | φ |
| Man bun | `swept` + `coil` | Soft sweep to a small knot 44° behind the top | 1 · groomed | φ |
| Curtain flow | `wornDown` + fringe + `taper` | Centre part; the front lifts 17 mm and falls to the cheekbone; sides to 1.95 to 2.3 U | 1 · soft | φ |
| Layered curtains | as Curtain flow + a top tier | Shorter curtains (fringe to 1.6 U, sides to 2.1 U) under a second lifted tier | 1, 2 · soft | φ |
| French crop | `crownComb` + `taper` | Everything forward to one blunt line at 1.08 U; a hard fade | 0 · groomed | flat |
| Soft lifted fringe | `backComb` + `crownComb` + `taper` | The front lifts 22 mm and falls 34° to one side; fuller sides, a low fade | 1 · soft | φ |

**How the men's cuts differ at the room's distance** (`shot_room_distance_mens_cuts_…jpg`): bare sides (Undercut, Buzz,
French crop) against covered ears (Waves, the curtains); a knot (Man bun); a straight fringe line (French crop) against
an open forehead (Slick back, Short crop, Side part); matt and bumpy (Textured crop, Curly top) against polished
(Slick back). Short crop, Side part and Soft lifted fringe are the closest three: they differ by part and lift only.

**Bangs picks** (`SEAT_BANGS`, `bangs()`), shown on Long straight, Bob and Short crop:

| Pick | The sheet | Fringe line |
|---|---|---|
| Curtain bangs (women) | Two sheets from the centre part, lifting 13 mm, falling out to the cheekbone | 1.62 U near the centre to 2.3 U at the temple |
| Blunt bangs (women) | One sheet from 0.5 U behind the hairline, ±46°, lying 5 mm off the forehead | 1.5 U |
| Textured fringe (men) | As blunt, ±38°, textured row, uneven | 1.3 U ± 0.15 |
| Curtain fringe (men) | As curtain bangs, shorter | 1.4 U to 1.72 U |

A cut in `SEAT_HAIR_OWN_FRINGE` never takes a second fringe (the prototype's bangs control says so and offers none).

## 7 · What must stay true

1. **φ silhouette.** Hair top to chin over temple width is φ within 3 % for every cut worn down. The sleek cuts worn
   flat and the tops over a fade stay exempt, as in `hair.test.ts`. Measured: every φ cut is within 3 % close-up; in
   the room's light version **Wolf cut is 1.550 (4.2 % under)**, all others within 3 %.
2. **Hairline 0.882 U** below the crown at the centre for women; men 0.90 U at the peak, within today's tolerances.
3. **Lengths on thirds lines.** Bob 3.3 U, long 6.8 to 7 U, fringes on their lines.
4. **Face clear.** Nothing over the face inside the temples below the fringe line (or 1.2 U with no fringe).
   The prototype counts this: 0 points for every cut and every bangs pick.
5. **Nothing below the nape.** No hair below 2.36 U at the back unless the cut is long (measured 2.36 to 2.47 U for
   every short and gathered cut).
6. **One fringe, never two.**
7. **Same hair for every guest with the cut** (seeded, no randomness at run time).
8. **Honest without the head's proportion:** no sculpt, never a guess.
9. **No prices and no price words anywhere** in the hair, the look sheet or its captions. Words follow `docs/brand.md`.

## 8 · The delta against today's code

| File | Extend | Retire |
|---|---|---|
| `lib/seat-plan-carmina/hair-cards.ts` | Keep `lookHairStrips` (name, cache per figure + cut + fringe, `ready`/`grow`, `frame`, `colour`) and `hairStripMeshes`. Replace what `grow` returns: the sculpted sheets (attributes `position · normal · hairUV · hairT · hairP`, where `hairP` = layer (+0.5 on a neat sheet), edge, shade, v; on a fade `hairP.y` is the density). A cut returns two meshes: hair, and its fade when it has one. `HAIR_STRIP_GUIDES` becomes the recipe table (§6): part offset, lengths in U, lifts, row, finish. Plain alpha test, no alpha-to-coverage (§3). | `growHairStrips` (random roots, per-strip ribbons, the grid-counted `hairOcc`), the per-strip strand drawing in `makeHairStripMaterial`, `hairSeed`, `hairOcc`. |
| `lib/seat-plan-carmina/materials.ts` | Add the hair set loader, one material per finish and the one blended fade material (§3). The fade draws after the hair (`renderOrder`). `stubble` can stay for a fallback. | `hair` (the 16-lock procedural shader) and `hairBase` once the room draws the light sheets. `CARMINA_COLOUR.hairSheen` goes with them. |
| `lib/seat-plan-carmina/figs.ts` | `HAIR_STYLES` maps each name to its recipe's room mesh. `buildCarminaCrowd` picks the finish material by cut. | The `ball`, `drape`, `torus`, `pony` shapes for hair, and the `HCAP` fringe caps, once every cut is sculpted. |
| Bake (`specs prototypes/carmina_seat_plan_3d_2026-12-02/bake/outfits.mjs`) | Bake the room meshes from the same recipes into `hairCap` (add `uv`, `hairT`, `hairP`), and store the scalp map (72 × 37 radii, about 2.7 KB a figure) in `prop` so the browser does not re-measure. | `bakeHairCap` and its `t` tips once nothing reads them. |
| `hair.test.ts`, `hair-cards.test.ts` | Same rules, measured on the new meshes: φ, hairline, thirds, face clear, one fringe, budgets (close-up under 16,000; room under 700), finite values, same every time. Add: the under layer covers the scalp; every `SEAT_HAIRS` name has a recipe. | The strip-shadow test (rule 4) and "strands end at the bun" in their current form. |
| `public/seat-plan/` | Add the four WebP maps. | — |

Do it cut by cut: a cut moves to sheets when its recipe is sculpted and its guards pass. Until then it keeps today's
shell and strips. No new migration, no new table, no new page.

## 9 · Files in this folder

| File | What |
|---|---|
| `hair_carmina_prototype.html` | The drawing candidate: all 26 cuts (women, men, girls, boys), the bangs picks, 6 colours, Carmina / Today / side by side, close-up / the room, day / evening, and six contact sheets (`?sheet=women`, `men`, `children`, `bangs`, `colours`, `menroom`) |
| `make_hair_textures.cjs` | Writes the hair set |
| `textures/` | The hair set (see §2), regenerated in round 2 (the soft row changed) |
| `vendor/` | three.js 0.184.0 (the product's version). `RoomEnvironment.js` is no longer used |
| `sheet_women_every_cut_front_three_quarters_back.jpg` | 12 women's cuts × 3 views |
| `sheet_men_every_cut_front_three_quarters_back.jpg` | 13 men's cuts × 3 views |
| `sheet_children_every_cut_front_three_quarters_back.jpg` | 7 girls' and 5 boys' cuts × 3 views, at child size |
| `sheet_bangs_picks.jpg` | No bangs and each pick, women and men, front and three-quarters |
| `shot_colours_one_set_six_tints.jpg` | One set, six colours, four cuts |
| `shot_room_distance_mens_cuts_side_by_side_today_vs_carmina.jpg` | The 13 men's cuts in their light versions at the room's distance, facing and turned away, today and Carmina |
| `shot_desktop_day_room_today_vs_carmina.jpg`, `shot_desktop_evening_room_carmina.jpg` | The room, 96 guests, 25 cuts |
| `before_after_taper_fade.jpg`, `before_after_mens_hairline.jpg`, `before_after_wave_ends.jpg` | Round 1 beside round 2 for the three fixed weak spots (round 1 re-rendered from the committed file) |
| `before_after_women_every_cut_today_vs_carmina.jpg`, `before_after_men_every_cut_today_vs_carmina.jpg` | Today's shipped room shell beside the new hair, every cut, drawn live in the same stage |
| `shot_desktop_day_long_waves.jpg`, `shot_desktop_evening_sleek_low_bun.jpg`, `shot_desktop_day_side_by_side_side_part.jpg` | Desktop page, day and evening |
| `shot_phone375_*.jpg` | 375 px wide: day, evening, side by side, the room, a sheet |

## 10 · Not verified, and known weak points

- **Not seen on a real phone or a real GPU.** Every shot is headless Chromium on a software renderer. Frame rate,
  memory, blending order of the fade against other transparent things in the room, and how plain alpha-tested edges
  look without alpha-to-coverage on a phone are unknown. The alpha-to-coverage fault was seen only in this renderer.
- **Side part** is the weakest men's cut close up: a small notch shows where the part meets the forehead, and from the
  back its top reads a little like a separate piece over the fade.
- **Hairline wisps are alpha-tested**, so close up they are crisp teeth, not soft hairs. The root shade softens them;
  a second soft pass would do more.
- **Wolf cut** is the weakest women's cut: three tiers read as steps from the back, and its room version misses φ by 4.2 %.
- **Textured fringe** (men's bangs) is ragged rather than piecey. **Pixie** and **French crop** read a little like a
  cap from the front.
- **Buzz** is an even dark grain: it shows no direction of growth and no highlight.
- **The fade has no light of its own beyond diffuse**, so on black hair it is darker than the hair above it.
- **In the room's light version** a few thin light slivers still show where a top sheet's edge meets the fade
  (Side part, seen at 3× zoom). The bright patch on the back of Slick back at distance is its highlight, not a gap.
- **Slick back, Undercut fade, Short crop** end their top in an uneven line at the back of the head.
- **Long hair has no strands over the shoulder** except Long waves' heavy side; Long straight, Long layers and Half-up
  all fall behind the shoulders.
- **Children** are the adult sculpt at 0.68. No child-specific proportion was drawn.
- **"Today" in the prototype is the room shell only** (the shipped caps and shapes with a copy of the shipped `hair`
  shader). Today's close-up strips are not re-rendered live.
- **The phone contact sheets' captions overlap** at 375 px (three cells across). The sheets are made for desktop.
- **The room in the prototype has no chairs or tables**, and all women and all men wear one outfit each.
- **The drawn texture set is a stand-in** for a photographed or Substance set (§2). The studio is code-made, not a
  photographed softbox.
- The guards in §7 were measured by the prototype's own `measure()`, not by the repo's tests. No repo test was run.
